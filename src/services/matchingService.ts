
import {
  ref,
  get,
  set,
  remove,
  update,
  onValue,
  onDisconnect,
  runTransaction,
  type Unsubscribe,
} from 'firebase/database';

import { rtdb } from '../firebase';
import { generateMatchId } from '../utils/formatters';
import {
  setLocalPresenceSnapshot,
  updatePresenceState,
  writeSecurityLog,
} from './presenceService';

import type { MatchRecord, QueueEntry } from '../types/chat';

export interface MatchFoundResult {
  matchId: string;
  strangerUid: string;
  match: MatchRecord;
}

async function areUsersBlocked(
  uidA: string,
  uidB: string
): Promise<boolean> {
  if (!rtdb) return false;

  const [aBlockedB, bBlockedA] = await Promise.all([
    get(ref(rtdb, `blockedUsers/${uidA}/${uidB}`)),
    get(ref(rtdb, `blockedUsers/${uidB}/${uidA}`)),
  ]);

  return aBlockedB.exists() || bBlockedA.exists();
}

async function closeAnyStaleActiveMatch(uid: string): Promise<void> {
  if (!rtdb || !uid) return;

  const userSnap = await get(
    ref(rtdb, `users/${uid}/activeMatchId`)
  );

  const oldMatchId = userSnap.val() as string | null;

  if (!oldMatchId || oldMatchId.startsWith('ai_')) return;

  const matchRef = ref(rtdb, `matches/${oldMatchId}`);
  const matchSnap = await get(matchRef);

  if (
    matchSnap.exists() &&
    matchSnap.val()?.status === 'active'
  ) {
    await update(matchRef, {
      status: 'ended',
      endedAt: Date.now(),
      endedBy: uid,
      endReason: 'disconnected',
    });
  }

  await update(ref(rtdb, `users/${uid}`), {
    uid,
    activeMatchId: null,
    sessionType: 'idle',
    queueStatus: 'idle',
    lastActiveAt: Date.now(),
  });
}

export async function leaveWaitingQueue(uid: string): Promise<void> {
  if (!rtdb || !uid) return;

  try {
    await remove(ref(rtdb, `waitingQueue/${uid}`));
  } catch (error) {
    console.error('[Matching] Queue cleanup failed:', error);
  }
}

export async function startHumanMatching(
  uid: string,
  onMatched: (result: MatchFoundResult) => void,
  onStatusChange: (
    phase: 'looking' | 'searching' | 'connecting'
  ) => void,
  onError: (err: Error) => void
): Promise<() => void> {
  if (!rtdb || !uid) {
    onError(new Error('Firebase is not configured or user is missing.'));
    return () => {};
  }

  let cancelled = false;
  let matchedAlready = false;
  let scanInProgress = false;
  let queueUnsub: Unsubscribe | null = null;
  let pollInterval: ReturnType<typeof setInterval> | null = null;

  const cleanup = () => {
    if (cancelled) return;

    cancelled = true;

    if (queueUnsub) {
      queueUnsub();
      queueUnsub = null;
    }

    if (pollInterval) {
      clearInterval(pollInterval);
      pollInterval = null;
    }

    void leaveWaitingQueue(uid);
  };

  const notifyError = (error: unknown) => {
    if (cancelled || matchedAlready) return;

    const err =
      error instanceof Error
        ? error
        : new Error(String(error));

    console.error('[Matching] Error:', err);
    cleanup();
    onError(err);
  };

  const finishMatch = async (
    result: MatchFoundResult
  ): Promise<void> => {
    if (cancelled || matchedAlready) return;

    matchedAlready = true;

    if (queueUnsub) {
      queueUnsub();
      queueUnsub = null;
    }

    if (pollInterval) {
      clearInterval(pollInterval);
      pollInterval = null;
    }

    // Room already exists. Update session records without
    // preventing either participant from entering the room.
    const updates = await Promise.allSettled([
      update(ref(rtdb!, `users/${uid}`), {
        uid,
        sessionType: 'human',
        queueStatus: 'chatting',
        activeMatchId: result.matchId,
        lastActiveAt: Date.now(),
      }),

      updatePresenceState(uid, 'chatting', result.matchId),

      leaveWaitingQueue(uid),

      writeSecurityLog(
        uid,
        'match_created',
        `Matched in room ${result.matchId}`
      ),
    ]);

    updates.forEach((item) => {
      if (item.status === 'rejected') {
        console.error(
          '[Matching] Session update failed:',
          item.reason
        );
      }
    });

    if (!cancelled) {
      onMatched(result);
    }
  };

  const tryClaimWaitingStranger = async (): Promise<MatchFoundResult | null> => {
    if (
      cancelled ||
      matchedAlready ||
      scanInProgress
    ) {
      return null;
    }

    scanInProgress = true;

    try {
      const queueSnap = await get(ref(rtdb, 'waitingQueue'));

      if (!queueSnap.exists()) return null;

      const candidates: QueueEntry[] = [];

      queueSnap.forEach((child) => {
        const value = child.val() as QueueEntry | null;

        if (
          !value ||
          !value.uid ||
          value.uid === uid ||
          value.status !== 'waiting'
        ) {
          return;
        }

        // joinedAt comes from the other device's clock, so a small
        // negative age is just clock skew, not a stale entry.
        // Presence is intentionally NOT required here: a waiting
        // queue entry is removed by onDisconnect when its owner
        // really leaves, while a presence record can briefly
        // disappear on reconnect and falsely block a real match.
        const age = Date.now() - (value.joinedAt || 0);

        if (age < -120000 || age > 120000) return;

        // Deterministic UID ownership:
        // Only the lexicographically smaller UID claims the larger UID.
        // This prevents both participants claiming each other.
        if (uid >= value.uid) return;

        candidates.push(value);
      });

      candidates.sort(
        (a, b) => (a.joinedAt || 0) - (b.joinedAt || 0)
      );

      for (const candidate of candidates) {
        if (cancelled || matchedAlready) return null;

        const blocked = await areUsersBlocked(uid, candidate.uid);

        if (blocked) continue;

        const matchId = generateMatchId(uid, candidate.uid);
        const candidateQueueRef = ref(
          rtdb,
          `waitingQueue/${candidate.uid}`
        );

        const txResult = await runTransaction(
          candidateQueueRef,
          (current) => {
            // RTDB first calls this with the local cache, which may
            // be null even though the entry exists on the server.
            // Returning undefined there would abort the claim
            // before it ever reaches the server, so fall back to
            // the entry we just read; if the server copy differs,
            // the transaction retries with the real current value.
            const entry = current || candidate;

            if (
              entry.status !== 'waiting' ||
              entry.uid !== candidate.uid
            ) {
              return;
            }

            return {
              ...entry,
              status: 'matched',
              matchedWith: uid,
              matchId,
            };
          }
        );

        if (!txResult.committed) continue;

        if (cancelled) return null;

        const claimedEntry = txResult.snapshot.val();

        if (
          claimedEntry?.status !== 'matched' ||
          claimedEntry?.matchedWith !== uid ||
          claimedEntry?.matchId !== matchId
        ) {
          continue;
        }

        onStatusChange('connecting');

        const matchRecord: MatchRecord = {
          id: matchId,
          type: 'human',
          status: 'active',
          participants: {
            [uid]: true,
            [candidate.uid]: true,
          },
          createdAt: Date.now(),
        };

        // Create the room before confirming the connection.
        await set(
          ref(rtdb, `matches/${matchId}`),
          matchRecord
        );

        const verifySnap = await get(
          ref(rtdb, `matches/${matchId}`)
        );

        if (!verifySnap.exists()) {
          throw new Error('Match room creation could not be verified.');
        }

        const verifiedMatch = verifySnap.val() as MatchRecord;

        if (
          verifiedMatch.status !== 'active' ||
          verifiedMatch.participants?.[uid] !== true ||
          verifiedMatch.participants?.[candidate.uid] !== true
        ) {
          throw new Error('Match room verification failed.');
        }

        return {
          matchId,
          strangerUid: candidate.uid,
          match: verifiedMatch,
        };
      }

      return null;
    } finally {
      scanInProgress = false;
    }
  };

  try {
    onStatusChange('looking');

    await leaveWaitingQueue(uid);
    await closeAnyStaleActiveMatch(uid);

    if (cancelled) return cleanup;

    // First check for an available human.
    const immediateMatch = await tryClaimWaitingStranger();

    if (immediateMatch && !cancelled) {
      await finishMatch(immediateMatch);
      return cleanup;
    }

    if (cancelled) return cleanup;

    // Join the human waiting queue.
    onStatusChange('searching');

    await updatePresenceState(uid, 'waiting', null);

    const myQueueRef = ref(rtdb, `waitingQueue/${uid}`);

    await onDisconnect(myQueueRef).remove();

    await set(myQueueRef, {
      uid,
      status: 'waiting',
      joinedAt: Date.now(),
    } satisfies QueueEntry);

    if (cancelled) {
      await leaveWaitingQueue(uid);
      return cleanup;
    }

    // Listen for another user claiming our queue.
    queueUnsub = onValue(
      myQueueRef,
      async (snap) => {
        if (
          cancelled ||
          matchedAlready ||
          !snap.exists()
        ) {
          return;
        }

        const entry = snap.val() as QueueEntry;

        if (
          entry.status !== 'matched' ||
          !entry.matchId ||
          !entry.matchedWith ||
          entry.matchedWith === uid
        ) {
          return;
        }

        onStatusChange('connecting');

        try {
          // Wait for the other participant to create the room.
          for (let attempt = 0; attempt < 20; attempt++) {
            if (cancelled || matchedAlready) return;

            const matchSnap = await get(
              ref(rtdb!, `matches/${entry.matchId}`)
            );

            if (matchSnap.exists()) {
              const match = matchSnap.val() as MatchRecord;

              if (
                match.status === 'active' &&
                match.participants?.[uid] === true &&
                match.participants?.[entry.matchedWith] === true
              ) {
                await finishMatch({
                  matchId: entry.matchId,
                  strangerUid: entry.matchedWith,
                  match,
                });

                return;
              }
            }

            await new Promise((resolve) =>
              setTimeout(resolve, 250)
            );
          }

          // Room was not created. Recover our queue.
          if (!cancelled && !matchedAlready) {
            const latestSnap = await get(myQueueRef);

            const latest = latestSnap.val() as QueueEntry | null;

            if (
              latest?.status === 'matched' &&
              latest.matchId === entry.matchId
            ) {
              await set(myQueueRef, {
                uid,
                status: 'waiting',
                joinedAt: Date.now(),
              } satisfies QueueEntry);
            }

            onStatusChange('searching');
          }
        } catch (error) {
          notifyError(error);
        }
      },
      (error) => {
        notifyError(error);
      }
    );

    // Self-heal our own queue entry, then search. The entry can
    // vanish while we are still searching: onDisconnect removes
    // it on a brief connection drop (and reconnect does not
    // restore it), and a stale cleanup from the previous search
    // can delete the fresh entry. Without this, we would look
    // "online and searching" forever while nobody can claim us.
    const heartbeatQueueEntry = async (): Promise<void> => {
      await runTransaction(myQueueRef, (current) => {
        if (current?.status === 'matched') {
          // Someone claimed us; never overwrite a matched entry.
          return;
        }
        if (
          current?.status === 'waiting' &&
          Date.now() - (current.joinedAt || 0) < 20000
        ) {
          return;
        }
        return {
          uid,
          status: 'waiting',
          joinedAt: Date.now(),
        } satisfies QueueEntry;
      });
    };

    const scanOnce = async (): Promise<void> => {
      if (cancelled || matchedAlready || scanInProgress) return;
      try {
        await heartbeatQueueEntry();
        const found = await tryClaimWaitingStranger();
        if (found && !cancelled && !matchedAlready) {
          await finishMatch(found);
        }
      } catch (error) {
        notifyError(error);
      }
    };

    // React immediately when anyone joins/leaves the queue,
    // instead of waiting for the next poll tick.
    const queueWatchUnsub = onValue(
      ref(rtdb!, 'waitingQueue'),
      () => {
        void scanOnce();
      },
      () => {}
    );
    const previousQueueUnsub = queueUnsub;
    queueUnsub = () => {
      previousQueueUnsub?.();
      queueWatchUnsub();
    };

    // Periodically search for another waiting human.
    pollInterval = setInterval(() => {
      void scanOnce();
    }, 2200);

  } catch (error) {
    notifyError(error);
  }

  return cleanup;
}
