export type MatchStatus = 'waiting' | 'active' | 'ended';
export type SessionType = 'human' | 'ai';
export type AiPersona = 'F' | 'M';

export interface TenQuestionAnswers {
  favoriteColor?: string;
  hobbies?: string;
  favoriteFood?: string;
  travelInterests?: string;
  favoriteSeason?: string;
  sleepingHabits?: string;
  favoriteMusicOrMovie?: string;
  lifeGoals?: string;
  talkOrListen?: string;
  friendshipValues?: string;
}

export type MatchingPhase =
  | 'idle'
  | 'authenticating'
  | 'looking'
  | 'searching'
  | 'connecting'
  | 'just_connected'
  | 'connected'
  | 'ai_questions'
  | 'ai_connected'
  | 'timeout'
  | 'ended'
  | 'error';

export type QueueStatus = 'idle' | 'browsing' | 'waiting' | 'matched' | 'chatting';

export interface UserSessionRecord {
  uid: string;
  createdAt: number;
  lastActiveAt: number;
  sessionType: SessionType | 'idle';
  queueStatus?: QueueStatus;
  activeMatchId?: string | null;
  rulesAcceptedAt?: number | null;
}

export interface PresenceRecord {
  uid: string;
  online: boolean;
  lastActive: number;
  queueStatus: QueueStatus;
  currentMatchId: string | null;
}

export interface QueueEntry {
  uid: string;
  status: 'waiting' | 'matched';
  joinedAt: number;
  matchedWith?: string | null;
  matchId?: string | null;
}

export interface MatchRecord {
  id: string;
  type: SessionType;
  status: 'active' | 'ended';
  participants: Record<string, boolean>;
  createdAt: number;
  endedAt?: number | null;
  endedBy?: string | null;
  endReason?: 'next' | 'ended' | 'disconnected' | 'reported' | 'blocked' | 'ai_finished';
  typing?: Record<string, boolean>;
  lastRead?: Record<string, number>;
}

export interface ChatMessage {
  id: string;
  senderUid: string;
  text: string;
  timestamp: number;
  status?: 'sending' | 'sent' | 'failed';
  isSystem?: boolean;
}

export type ReportReason =
  | 'spam'
  | 'harassment'
  | 'inappropriate'
  | 'underage'
  | 'personal_info_solicitation'
  | 'other';

export interface ReportRecord {
  id: string;
  reporterUid: string;
  reportedUid: string;
  matchId: string;
  sessionType: SessionType;
  reason: ReportReason;
  details: string;
  transcript: Array<{
    sender: 'reporter' | 'stranger';
    text: string;
    timestamp: number;
  }>;
  createdAt: number;
  status: 'pending' | 'reviewed' | 'resolved';
}

export interface SecurityLogRecord {
  id: string;
  uid: string;
  event:
    | 'auth_anonymous'
    | 'match_created'
    | 'match_ended'
    | 'report_submitted'
    | 'user_blocked'
    | 'admin_login_success'
    | 'admin_login_denied'
    | 'permission_error';
  details: string;
  timestamp: number;
}

export interface AppSettings {
  aiFallbackSeconds: number;
  aiDemoEnabled: boolean;
  retentionDays: number;
  maintenanceMode: boolean;
}

export interface FeedbackRecord {
  id: string;
  uid: string;
  category: 'bug' | 'feature' | 'safety' | 'general';
  message: string;
  createdAt: number;
}
