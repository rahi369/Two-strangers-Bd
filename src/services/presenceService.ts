import { signInAnonymously } from 'firebase/auth';
import {
  ref,
  set,
  update,
  onValue,
  onDisconnect,
  runTransaction,
  serverTimestamp,
  push,
  get,
  type Unsubscribe,
} from 'firebase/database';
import { auth, rtdb, isFirebaseConfigured } from '../firebase';
import type { AppSettings, QueueStatus, SecurityLogRecord } from '../types/chat';

export const DEFAULT_SETTINGS: AppSettings = {
  aiFallbackSeconds: 30,
  aiDemoEnabled: true,
  retentionDays: 7,
  maintenanceMode: false,
};

let pendingAnonymousSession: Promise<string> | null = null;
let latestPresenceState: { queueStatus: QueueStatus; currentMatchId: string | null } = {
  queueStatus: 'browsing',
  currentMatchId: null,
};

export function setLocalPresenceSnapshot(
  queueStatus: QueueStatus,
  currentMatchId: string | null = null
): void {
  latestPresenceState = { queueStatus, currentMatchId };
}

export function formatFirebaseAuthError(err: unknown): Error {
  const rawMsg = err instanceof Error ? err.message : String(err || 'Authentication failed');
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  if (code === 'auth/admin-restricted-operation' || rawMsg.includes('admin-restricted-operation')) {
    return new Error(
      'Firebase: Error (auth/admin-restricted-operation). Check Firebase Console -> Authentication -> Settings -> User actions ("Enable create (sign-up)" must be ON) and verify Sign-in method -> Anonymous is Enabled for this exact project.'
    );
  }
  if (code === 'auth/operation-not-allowed' || rawMsg.includes('operation-not-allowed')) {
    return new Error(
      'Firebase: Error (auth/operation-not-allowed). Enable Anonymous Authentication in Firebase Console -> Authentication -> Sign-in method.'
    );
  }
  return err instanceof Error ? err : new Error(rawMsg);
}

export async function writeSecurityLog(
  uid: string,
  event: SecurityLogRecord['event'],
  details: string
): Promise<void> {
  if (!rtdb || !uid) return;
  try {
    const logsRef = ref(rtdb, 'securityLogs');
    const newLogRef = push(logsRef);
    await set(newLogRef, {
      id: newLogRef.key || `log_${Date.now()}`,
      uid,
      event,
      details,
      timestamp: Date.now(),
    });
  } catch {
    // Non-blocking audit log
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error('RTDB_SYNC_TIMEOUT')), ms)
    ),
  ]);
}

async function syncUserSessionRecord(uid: string): Promise<void> {
  if (!rtdb) return;
  try {
    const userRef = ref(rtdb, `users/${uid}`);
    const snap = await withTimeout(get(userRef), 3500);
    if (!snap.exists()) {
      await set(userRef, {
        uid,
        createdAt: Date.now(),
        lastActiveAt: Date.now(),
        sessionType: 'idle',
        queueStatus: latestPresenceState.queueStatus,
        activeMatchId: latestPresenceState.currentMatchId,
      });
    } else {
      await update(userRef, {
        uid,
        lastActiveAt: Date.now(),
      });
    }
  } catch {
    // Non-blocking fallback so auth still completes even if RTDB connection is delayed
    try {
      await update(ref(rtdb, `users/${uid}`), {
        uid,
        lastActiveAt: Date.now(),
      });
    } catch {
      // Ignore if offline
    }
  }
}

export async function ensureAnonymousSession(): Promise<string> {
  if (!isFirebaseConfigured || !auth || !rtdb) {
    throw new Error('FIREBASE_NOT_CONFIGURED');
  }

  if (auth.currentUser) {
    const uid = auth.currentUser.uid;
    void syncUserSessionRecord(uid);
    return uid;
  }

  if (pendingAnonymousSession) {
    return pendingAnonymousSession;
  }

  pendingAnonymousSession = (async () => {
    try {
      const cred = await signInAnonymously(auth);
      const uid = cred.user.uid;
      void writeSecurityLog(uid, 'auth_anonymous', 'Anonymous session initialized');
      void syncUserSessionRecord(uid);

      // Increment totalVisitors once per browser session
      const visitorKey = 'tsbd_visitor_counted';
      if (typeof sessionStorage !== 'undefined' && !sessionStorage.getItem(visitorKey)) {
        sessionStorage.setItem(visitorKey, '1');
        const statsRef = ref(rtdb, 'stats/totalVisitors');
        runTransaction(statsRef, (current) => {
          return (typeof current === 'number' ? current : 0) + 1;
        }).catch(() => {});
      }

      return uid;
    } catch (err) {
      throw formatFirebaseAuthError(err);
    } finally {
      pendingAnonymousSession = null;
    }
  })();

  return pendingAnonymousSession;
}

export function registerPresence(
  uid: string,
  initialStatus: QueueStatus = 'browsing',
  initialMatchId: string | null = null
): () => void {
  if (!rtdb || !uid) return () => {};

  latestPresenceState = {
    queueStatus: initialStatus,
    currentMatchId: initialMatchId,
  };

  const myPresenceRef = ref(rtdb, `presence/${uid}`);
  const myQueueRef = ref(rtdb, `waitingQueue/${uid}`);
  const myUserRef = ref(rtdb, `users/${uid}`);
  const connectedRef = ref(rtdb, '.info/connected');

  const unsub = onValue(connectedRef, (snap) => {
    if (snap.val() === true) {
      // Clean up presence & stale queue entry automatically on internet disconnect
      onDisconnect(myPresenceRef).remove().catch(() => {});
      onDisconnect(myQueueRef).remove().catch(() => {});
      onDisconnect(myUserRef)
        .update({
          uid,
          queueStatus: 'idle',
          activeMatchId: null,
          lastActiveAt: serverTimestamp(),
        })
        .catch(() => {});

      set(myPresenceRef, {
        uid,
        online: true,
        lastActive: serverTimestamp(),
        queueStatus: latestPresenceState.queueStatus,
        currentMatchId: latestPresenceState.currentMatchId,
      }).catch(() => {});
    }
  });

  return () => {
    unsub();
  };
}

export async function updatePresenceState(
  uid: string,
  queueStatus: QueueStatus,
  currentMatchId: string | null = null
): Promise<void> {
  latestPresenceState = { queueStatus, currentMatchId };
  if (!rtdb || !uid) return;
  try {
    await Promise.all([
      update(ref(rtdb, `presence/${uid}`), {
        uid,
        online: true,
        lastActive: serverTimestamp(),
        queueStatus,
        currentMatchId,
      }),
      update(ref(rtdb, `users/${uid}`), {
        uid,
        queueStatus,
        activeMatchId: currentMatchId,
        lastActiveAt: Date.now(),
      }),
    ]);
  } catch {
    // Ignore transient presence errors
  }
}

export function subscribeOnlineCount(
  callback: (count: number) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!rtdb || !isFirebaseConfigured) {
    callback(0);
    return () => {};
  }

  const presenceRef = ref(rtdb, 'presence');
  return onValue(
    presenceRef,
    (snap) => {
      if (!snap.exists()) {
        callback(0);
        return;
      }
      let count = 0;
      snap.forEach((child) => {
        const val = child.val();
        if (val && val.online === true) {
          count += 1;
        }
      });
      callback(count);
    },
    (err) => {
      callback(0);
      if (onError) onError(err);
    }
  );
}

export function subscribeConnectionState(callback: (connected: boolean) => void): Unsubscribe {
  if (!rtdb || !isFirebaseConfigured) {
    callback(false);
    return () => {};
  }
  const connectedRef = ref(rtdb, '.info/connected');
  return onValue(connectedRef, (snap) => {
    callback(snap.val() === true);
  });
}

export async function fetchAppSettings(): Promise<AppSettings> {
  if (!rtdb || !isFirebaseConfigured) return DEFAULT_SETTINGS;
  try {
    const snap = await get(ref(rtdb, 'settings'));
    if (!snap.exists()) return DEFAULT_SETTINGS;
    const loaded = snap.val();
    return {
      ...DEFAULT_SETTINGS,
      ...loaded,
      aiFallbackSeconds: Math.max(30, Number(loaded?.aiFallbackSeconds) || 30),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}
