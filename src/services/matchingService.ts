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
import { setLocalPresenceSnapshot, updatePresenceState, writeSecurityLog } from './presenceService';
import type { MatchRecord, QueueEntry } from '../types/chat';

export interface MatchFoundResult {
  matchId: string;
  strangerUid: string;
  match: MatchRecord;
}

/**
 * Checks if either user has blocked the other at database level.
 */
async function areUsersBlocked(uidA: string, uidB: string): Promise<boolean> {
  if (!rtdb) return false;
  try {
    const [aBlockedB, bBlockedA] = await Promise.all([
      get(ref(rtdb, `blockedUsers/${uidA}/${uidB}`)),
      get(ref(rtdb, `blockedUsers/${uidB}/${uidA}`)),
    ]);
    return aBlockedB.exists() || bBlockedA.exists();
  } catch {
    return false;
  }
}

/**
 * Ensures the user is not simultaneously attached to an old active room.
 */
async function closeAnyStaleActiveMatch(uid: string): Promise<void> {
  if (!rtdb || !uid) return;
  try {
    const userSnap = await get(ref(rtdb, `users/${uid}/activeMatchId`));
    const oldMatchId = userSnap.val() as string | null;
    if (oldMatchId && !oldMatchId.startsWith('ai_')) {
      const matchSnap = await get(ref(rtdb, `matches/${oldMatchId}`));
      if (matchSnap.exists() && matchSnap.val()?.status === 'active') {
        await update(ref(rtdb, `matches/${oldMatchId}`), {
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
        lastActiveAt: Date.now(),
      });
    }
  } catch {
    // Non-blocking cleanup
  }
}

export async function leaveWaitingQueue(uid: string): Promise<void> {
  if (!rtdb || !uid) return;
  try {
    await remove(ref(rtdb, `waitingQueue/${uid}`));
  } catch {
    // Ignore cleanup errors
  }
}

/**
 * Attempts to match with a waiting human stranger using an atomic RTDB transaction
 * to prevent duplicate matching, double-room joining, and self-matching.
 * If no human is currently waiting, enters /waitingQueue/{uid} and listens for an incoming match.
 */
export async function startHumanMatching(
  uid: string,
  onMatched: (result: MatchFoundResult) => void,
  onStatusChange: (phase: 'looking' | 'searching' | 'connecting') => void,
  onError: (err: Error) => void
): Promise<() => void> {
  if (!rtdb) {
    onError(new Error('FIREBASE_NOT_CONFIGURED'));
    return () => {};
  }

  let cancelled = false;
  let queueUnsub: Unsubscribe | null = null;
  let pollInterval: ReturnType<typeof setInterval> | null = null;
  let matchedAlready = false;

  const cleanup = () => {
    cancelled = true;
    if (queueUnsub) {
      queueUnsub();
      queueUnsub = null;
    }
    if (pollInterval) {
      clearInterval(pollInterval);
      pollInterval = null;
    }
    leaveWaitingQueue(uid);
  };

  const tryClaimWaitingStranger = async (isPolling = false): Promise<MatchFoundResult | null> => {
    if (!rtdb || cancelled || matchedAlready) return null;

    const [queueSnap, presenceSnap] = await Promise.all([
      get(ref(rtdb, 'waitingQueue')),
      get(ref(rtdb, 'presence')),
    ]);
    if (!queueSnap.exists()) return null;

    const onlineMap = new Map<string, boolean>();
    if (presenceSnap.exists()) {
      presenceSnap.forEach((pChild) => {
        const pVal = pChild.val();
        if (pVal && pVal.online === true) {
          onlineMap.set(pChild.key || pVal.uid, true);
        }
      });
    }

    const candidates: QueueEntry[] = [];
    queueSnap.forEach((child) => {
      const val = child.val() as QueueEntry | null;
      if (
        val &&
        val.uid &&
        val.uid !== uid &&
        val.status === 'waiting' &&
        Date.now() - (val.joinedAt || 0) < 90_000
      ) {
        // Skip disconnected / stale queue entries whose presence is offline
        if (presenceSnap.exists() && !onlineMap.get(val.uid)) {
          return;
        }
        // Tie-break by UID when polling to prevent mutual simultaneous double-rooms
        if (!isPolling || uid < val.uid || Date.now() - (val.joinedAt || 0) > 4000) {
          candidates.push(val);
        }
      }
    });

    candidates.sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));

    for (const candidate of candidates) {
      if (cancelled || matchedAlready) return null;

      const blocked = await areUsersBlocked(uid, candidate.uid);
      if (blocked) continue;

      const matchId = generateMatchId(uid, candidate.uid);
      const candidateQueueRef = ref(rtdb, `waitingQueue/${candidate.uid}`);

      try {
        const txResult = await runTransaction(candidateQueueRef, (current) => {
          if (!current || current.status !== 'waiting' || current.uid === uid) {
            return; // Abort transaction
          }
          return {
            ...current,
            status: 'matched',
            matchedWith: uid,
            matchId,
          };
        });

        if (txResult.committed && txResult.snapshot.val()?.matchedWith === uid) {
          matchedAlready = true;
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

          await set(ref(rtdb, `matches/${matchId}`), matchRecord);
          await update(ref(rtdb, `users/${uid}`), {
            uid,
            sessionType: 'human',
            queueStatus: 'chatting',
            activeMatchId: matchId,
            lastActiveAt: Date.now(),
          });
          await updatePresenceState(uid, 'chatting', matchId);
          await leaveWaitingQueue(uid);
          await writeSecurityLog(uid, 'match_created', `Matched in room ${matchId}`);

          return {
            matchId,
            strangerUid: candidate.uid,
            match: matchRecord,
          };
        }
      } catch {
        continue;
      }
    }

    return null;
  };

  try {
    onStatusChange('looking');
    // 1. Clean self queue & ensure no lingering active room
    await leaveWaitingQueue(uid);
    await closeAnyStaleActiveMatch(uid);

    // 2. Immediate scan for waiting humans
    const immediateMatch = await tryClaimWaitingStranger(false);
    if (immediateMatch && !cancelled) {
      matchedAlready = true;
      onMatched(immediateMatch);
      return cleanup;
    }

    if (cancelled) return cleanup;

    // 3. Join waiting queue so another human can claim us
    onStatusChange('searching');
    await updatePresenceState(uid, 'waiting', null);

    const myQueueRef = ref(rtdb, `waitingQueue/${uid}`);
    await onDisconnect(myQueueRef).remove();
    await set(myQueueRef, {
      uid,
      status: 'waiting',
      joinedAt: Date.now(),
    } satisfies QueueEntry);

    // 4. Listen for incoming match claim on our queue entry
    queueUnsub = onValue(myQueueRef, async (snap) => {
      if (cancelled || matchedAlready || !snap.exists()) return;
      const entry = snap.val() as QueueEntry;
      if (
        entry.status === 'matched' &&
        entry.matchId &&
        entry.matchedWith &&
        entry.matchedWith !== uid
      ) {
        onStatusChange('connecting');
        for (let attempt = 0; attempt < 10; attempt += 1) {
          if (cancelled || matchedAlready) return;
          const matchSnap = await get(ref(rtdb!, `matches/${entry.matchId}`));
          if (matchSnap.exists()) {
            const matchVal = matchSnap.val() as MatchRecord;
            if (matchVal.participants?.[uid] === true && matchVal.status === 'active') {
              matchedAlready = true;
              await update(ref(rtdb!, `users/${uid}`), {
                uid,
                sessionType: 'human',
                queueStatus: 'chatting',
                activeMatchId: entry.matchId,
                lastActiveAt: Date.now(),
              });
              setLocalPresenceSnapshot('chatting', entry.matchId);
              await updatePresenceState(uid, 'chatting', entry.matchId);
              await leaveWaitingQueue(uid);
              onMatched({
                matchId: entry.matchId,
                strangerUid: entry.matchedWith,
                match: matchVal,
              });
              return;
            }
          }
          await new Promise((r) => setTimeout(r, 250));
        }

        // Peer dropped mid-handshake before creating match room; recover back into queue
        if (!cancelled && !matchedAlready) {
          onStatusChange('searching');
          await updatePresenceState(uid, 'waiting', null);
          await set(myQueueRef, {
            uid,
            status: 'waiting',
            joinedAt: Date.now(),
          } satisfies QueueEntry).catch(() => {});
        }
      }
    });

    // 5. Periodic re-scan while waiting
    pollInterval = setInterval(async () => {
      if (cancelled || matchedAlready) return;
      const found = await tryClaimWaitingStranger(true);
      if (found && !cancelled && !matchedAlready) {
        matchedAlready = true;
        cleanup();
        onMatched(found);
      }
    }, 2200);
  } catch (err) {
    onError(err instanceof Error ? err : new Error('Failed to start matching'));
  }

  return cleanup;
}
