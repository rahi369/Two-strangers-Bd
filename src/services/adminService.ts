import {
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { ref, get, onValue, update, set, type Unsubscribe } from 'firebase/database';
import { auth, rtdb, isFirebaseConfigured } from '../firebase';
import { DEFAULT_SETTINGS, formatFirebaseAuthError, writeSecurityLog } from './presenceService';
import type {
  AppSettings,
  ChatMessage,
  FeedbackRecord,
  MatchRecord,
  ReportRecord,
  SecurityLogRecord,
  UserSessionRecord,
} from '../types/chat';

export async function checkIsAdmin(uid: string): Promise<boolean> {
  if (!rtdb || !uid || !isFirebaseConfigured) return false;
  try {
    const snap = await get(ref(rtdb, `admins/${uid}`));
    return snap.exists() && snap.val() === true;
  } catch {
    return false;
  }
}

export async function loginAdminWithEmail(email: string, password: string): Promise<string> {
  if (!auth || !rtdb || !isFirebaseConfigured) {
    throw new Error('Firebase is not configured yet.');
  }

  let uid = '';
  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    uid = cred.user.uid;
  } catch (err) {
    throw formatFirebaseAuthError(err);
  }

  const isAdmin = await checkIsAdmin(uid);

  if (!isAdmin) {
    await writeSecurityLog(uid, 'admin_login_denied', `Non-admin login attempt for ${email}`);
    await signOut(auth);
    throw new Error(
      'Access denied: Your Firebase UID is not listed under /admins/{uid} in Realtime Database.'
    );
  }

  await writeSecurityLog(uid, 'admin_login_success', `Admin signed in (${email})`);
  return uid;
}

export async function loginAdminWithGoogle(): Promise<string> {
  if (!auth || !rtdb || !isFirebaseConfigured) {
    throw new Error('Firebase is not configured yet.');
  }

  let uid = '';
  let userEmail = 'google-user';
  try {
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);
    uid = cred.user.uid;
    userEmail = cred.user.email || 'google-user';
  } catch (err) {
    throw formatFirebaseAuthError(err);
  }

  const isAdmin = await checkIsAdmin(uid);
  if (!isAdmin) {
    await writeSecurityLog(uid, 'admin_login_denied', `Non-admin Google login attempt (${userEmail})`);
    await signOut(auth);
    throw new Error(
      `Access denied: Your Google UID (${uid}) is not listed under /admins/${uid} in Realtime Database.`
    );
  }

  await writeSecurityLog(uid, 'admin_login_success', `Admin signed in via Google (${userEmail})`);
  return uid;
}

export async function logoutAdmin(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export interface AdminSnapshotData {
  totalVisitors: number;
  onlineUsers: number;
  waitingUsers: number;
  activeHumanChats: MatchRecord[];
  activeAiChats: MatchRecord[];
  recentEndedChats: MatchRecord[];
  reports: ReportRecord[];
  blockedPairsCount: number;
  userSessions: UserSessionRecord[];
  securityLogs: SecurityLogRecord[];
  feedbackList: FeedbackRecord[];
  settings: AppSettings;
}

export function subscribeAdminData(
  onUpdate: (data: AdminSnapshotData) => void,
  onPermissionError: (msg: string) => void
): Unsubscribe {
  if (!rtdb) return () => {};

  const state: AdminSnapshotData = {
    totalVisitors: 0,
    onlineUsers: 0,
    waitingUsers: 0,
    activeHumanChats: [],
    activeAiChats: [],
    recentEndedChats: [],
    reports: [],
    blockedPairsCount: 0,
    userSessions: [],
    securityLogs: [],
    feedbackList: [],
    settings: DEFAULT_SETTINGS,
  };

  const emit = () => onUpdate({ ...state });

  const unsubs: Unsubscribe[] = [];

  unsubs.push(
    onValue(
      ref(rtdb, 'stats/totalVisitors'),
      (snap) => {
        state.totalVisitors = typeof snap.val() === 'number' ? snap.val() : 0;
        emit();
      },
      (err) => onPermissionError(err.message)
    )
  );

  unsubs.push(
    onValue(
      ref(rtdb, 'presence'),
      (snap) => {
        let count = 0;
        snap.forEach((c) => {
          if (c.val()?.online === true) count += 1;
        });
        state.onlineUsers = count;
        emit();
      },
      (err) => onPermissionError(err.message)
    )
  );

  unsubs.push(
    onValue(
      ref(rtdb, 'waitingQueue'),
      (snap) => {
        let waiting = 0;
        snap.forEach((c) => {
          if (c.val()?.status === 'waiting') waiting += 1;
        });
        state.waitingUsers = waiting;
        emit();
      },
      (err) => onPermissionError(err.message)
    )
  );

  unsubs.push(
    onValue(
      ref(rtdb, 'matches'),
      (snap) => {
        const human: MatchRecord[] = [];
        const ai: MatchRecord[] = [];
        const ended: MatchRecord[] = [];
        snap.forEach((c) => {
          const val = c.val() as MatchRecord;
          if (!val) return;
          if (val.status === 'active') {
            if (val.type === 'ai') ai.push(val);
            else human.push(val);
          } else {
            ended.push(val);
          }
        });
        human.sort((a, b) => b.createdAt - a.createdAt);
        ai.sort((a, b) => b.createdAt - a.createdAt);
        ended.sort((a, b) => (b.endedAt || b.createdAt) - (a.endedAt || a.createdAt));
        state.activeHumanChats = human;
        state.activeAiChats = ai;
        state.recentEndedChats = ended.slice(0, 25);
        emit();
      },
      (err) => onPermissionError(err.message)
    )
  );

  unsubs.push(
    onValue(
      ref(rtdb, 'reports'),
      (snap) => {
        const list: ReportRecord[] = [];
        snap.forEach((c) => {
          const val = c.val() as ReportRecord;
          if (val) list.push({ ...val, id: c.key || val.id });
        });
        list.sort((a, b) => b.createdAt - a.createdAt);
        state.reports = list;
        emit();
      },
      (err) => onPermissionError(err.message)
    )
  );

  unsubs.push(
    onValue(
      ref(rtdb, 'blockedUsers'),
      (snap) => {
        let total = 0;
        snap.forEach((userNode) => {
          userNode.forEach(() => {
            total += 1;
          });
        });
        state.blockedPairsCount = total;
        emit();
      },
      (err) => onPermissionError(err.message)
    )
  );

  unsubs.push(
    onValue(
      ref(rtdb, 'users'),
      (snap) => {
        const list: UserSessionRecord[] = [];
        snap.forEach((c) => {
          const val = c.val() as UserSessionRecord;
          if (val) list.push(val);
        });
        list.sort((a, b) => (b.lastActiveAt || 0) - (a.lastActiveAt || 0));
        state.userSessions = list.slice(0, 50);
        emit();
      },
      (err) => onPermissionError(err.message)
    )
  );

  unsubs.push(
    onValue(
      ref(rtdb, 'securityLogs'),
      (snap) => {
        const list: SecurityLogRecord[] = [];
        snap.forEach((c) => {
          const val = c.val() as SecurityLogRecord;
          if (val) list.push({ ...val, id: c.key || val.id });
        });
        list.sort((a, b) => b.timestamp - a.timestamp);
        state.securityLogs = list.slice(0, 60);
        emit();
      },
      (err) => onPermissionError(err.message)
    )
  );

  unsubs.push(
    onValue(
      ref(rtdb, 'feedback'),
      (snap) => {
        const list: FeedbackRecord[] = [];
        snap.forEach((c) => {
          const val = c.val() as FeedbackRecord;
          if (val) list.push({ ...val, id: c.key || val.id });
        });
        list.sort((a, b) => b.createdAt - a.createdAt);
        state.feedbackList = list.slice(0, 30);
        emit();
      },
      () => {}
    )
  );

  unsubs.push(
    onValue(ref(rtdb, 'settings'), (snap) => {
      if (snap.exists()) {
        state.settings = { ...DEFAULT_SETTINGS, ...snap.val() };
        emit();
      }
    })
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function fetchChatTranscriptForAdmin(chatId: string): Promise<ChatMessage[]> {
  if (!rtdb || !chatId) return [];
  const snap = await get(ref(rtdb, `chats/${chatId}/messages`));
  if (!snap.exists()) return [];
  const list: ChatMessage[] = [];
  snap.forEach((c) => {
    const val = c.val();
    if (val) {
      list.push({
        id: c.key || val.id,
        senderUid: val.senderUid,
        text: val.text,
        timestamp: val.timestamp,
      });
    }
  });
  list.sort((a, b) => a.timestamp - b.timestamp);
  return list;
}

export async function updateReportStatus(
  reportId: string,
  status: ReportRecord['status']
): Promise<void> {
  if (!rtdb) return;
  await update(ref(rtdb, `reports/${reportId}`), { status });
}

export async function forceEndMatchByAdmin(matchId: string, adminUid: string): Promise<void> {
  if (!rtdb) return;
  await update(ref(rtdb, `matches/${matchId}`), {
    status: 'ended',
    endedAt: Date.now(),
    endedBy: adminUid,
    endReason: 'ended',
  });
}

export async function saveAdminSettings(settings: AppSettings): Promise<void> {
  if (!rtdb) return;
  await set(ref(rtdb, 'settings'), settings);
}
