import {
  ref,
  push,
  set,
  update,
  onValue,
  onDisconnect,
  query,
  limitToLast,
  type Unsubscribe,
} from 'firebase/database';
import { rtdb } from '../firebase';
import { sanitizeMessageText } from '../utils/formatters';
import { setLocalPresenceSnapshot, writeSecurityLog } from './presenceService';
import type { ChatMessage, MatchRecord } from '../types/chat';

export function subscribeMatch(
  matchId: string,
  onMatch: (match: MatchRecord | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!rtdb || !matchId) return () => {};
  const matchRef = ref(rtdb, `matches/${matchId}`);
  return onValue(
    matchRef,
    (snap) => {
      if (!snap.exists()) {
        onMatch(null);
        return;
      }
      onMatch(snap.val() as MatchRecord);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export function subscribeMessages(
  matchId: string,
  onMessages: (messages: ChatMessage[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!rtdb || !matchId) return () => {};
  const messagesQuery = query(ref(rtdb, `chats/${matchId}/messages`), limitToLast(200));
  return onValue(
    messagesQuery,
    (snap) => {
      const list: ChatMessage[] = [];
      snap.forEach((child) => {
        const val = child.val();
        if (val) {
          list.push({
            id: child.key || val.id,
            senderUid: val.senderUid,
            text: val.text,
            timestamp: val.timestamp,
            status: 'sent',
          });
        }
      });
      list.sort((a, b) => a.timestamp - b.timestamp);
      onMessages(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function sendMessage(
  matchId: string,
  senderUid: string,
  rawText: string
): Promise<string> {
  if (!rtdb) throw new Error('Database unavailable');
  const text = sanitizeMessageText(rawText);
  if (!text) throw new Error('Empty message cannot be sent');

  const messagesRef = ref(rtdb, `chats/${matchId}/messages`);
  const newMsgRef = push(messagesRef);
  const id = newMsgRef.key || `msg_${Date.now()}`;

  await set(newMsgRef, {
    id,
    senderUid,
    text,
    timestamp: Date.now(),
  });

  return id;
}

export async function setTypingState(
  matchId: string,
  uid: string,
  isTyping: boolean
): Promise<void> {
  if (!rtdb || !matchId || !uid) return;
  try {
    const typingRef = ref(rtdb, `matches/${matchId}/typing/${uid}`);
    if (isTyping) {
      await onDisconnect(typingRef).remove();
      await set(typingRef, true);
    } else {
      await set(typingRef, false);
    }
  } catch {
    // Ignore typing errors if match already ended
  }
}

export async function updateLastRead(
  matchId: string,
  uid: string,
  timestamp: number
): Promise<void> {
  if (!rtdb || !matchId || !uid) return;
  try {
    await set(ref(rtdb, `matches/${matchId}/lastRead/${uid}`), timestamp);
  } catch {
    // Ignore if match ended
  }
}

export async function endMatch(
  matchId: string,
  uid: string,
  reason: MatchRecord['endReason'] = 'ended'
): Promise<void> {
  if (!rtdb || !matchId || !uid) return;
  setLocalPresenceSnapshot('browsing', null);
  try {
    await update(ref(rtdb, `matches/${matchId}`), {
      status: 'ended',
      endedAt: Date.now(),
      endedBy: uid,
      endReason: reason,
    });
    await set(ref(rtdb, `matches/${matchId}/typing/${uid}`), false).catch(() => {});
    await update(ref(rtdb, `users/${uid}`), {
      uid,
      sessionType: 'idle',
      queueStatus: 'browsing',
      activeMatchId: null,
      lastActiveAt: Date.now(),
    }).catch(() => {});
    await update(ref(rtdb, `presence/${uid}`), {
      uid,
      online: true,
      queueStatus: 'browsing',
      currentMatchId: null,
      lastActive: Date.now(),
    }).catch(() => {});
    await writeSecurityLog(uid, 'match_ended', `Ended match ${matchId} (${reason})`);
  } catch {
    // Match may already be ended by peer
  }
}

/**
 * Registers an AI Demo session separately in RTDB (if Firebase is configured)
 * so Admin Dashboard tracks Active AI Chats separately from Active Human Chats.
 */
export async function registerAiSessionInDb(uid: string, sessionId: string): Promise<void> {
  if (!rtdb || !uid) return;
  setLocalPresenceSnapshot('chatting', sessionId);
  try {
    await set(ref(rtdb, `matches/${sessionId}`), {
      id: sessionId,
      type: 'ai',
      status: 'active',
      participants: {
        [uid]: true,
      },
      createdAt: Date.now(),
    });
    await update(ref(rtdb, `users/${uid}`), {
      uid,
      sessionType: 'ai',
      queueStatus: 'chatting',
      activeMatchId: sessionId,
      lastActiveAt: Date.now(),
    });
    await update(ref(rtdb, `presence/${uid}`), {
      uid,
      online: true,
      queueStatus: 'chatting',
      currentMatchId: sessionId,
      lastActive: Date.now(),
    });
  } catch {
    // Safe fallback if offline demo
  }
}
