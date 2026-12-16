import { ref, push, set } from 'firebase/database';
import { rtdb } from '../firebase';
import { writeSecurityLog } from './presenceService';
import type { ChatMessage, ReportReason, ReportRecord, SessionType } from '../types/chat';

export async function submitReport(params: {
  reporterUid: string;
  reportedUid: string;
  matchId: string;
  sessionType: SessionType;
  reason: ReportReason;
  details: string;
  messages: ChatMessage[];
}): Promise<string> {
  if (!rtdb) {
    throw new Error('Firebase is not configured. Report could not be saved.');
  }

  const reportsRef = ref(rtdb, 'reports');
  const newReportRef = push(reportsRef);
  const id = newReportRef.key || `rep_${Date.now()}`;

  const transcript = params.messages
    .filter((m) => !m.isSystem)
    .slice(-40)
    .map((m) => ({
      sender: (m.senderUid === params.reporterUid ? 'reporter' : 'stranger') as
        | 'reporter'
        | 'stranger',
      text: m.text,
      timestamp: m.timestamp,
    }));

  const record: ReportRecord = {
    id,
    reporterUid: params.reporterUid,
    reportedUid: params.reportedUid || 'ai_demo',
    matchId: params.matchId,
    sessionType: params.sessionType,
    reason: params.reason,
    details: params.details.trim().slice(0, 500),
    transcript,
    createdAt: Date.now(),
    status: 'pending',
  };

  await set(newReportRef, record);
  await writeSecurityLog(
    params.reporterUid,
    'report_submitted',
    `Report ${id} (${params.reason}) on match ${params.matchId}`
  );

  return id;
}

export async function blockStranger(uid: string, strangerUid: string): Promise<void> {
  if (!rtdb || !uid || !strangerUid || strangerUid === 'ai_demo') return;
  await set(ref(rtdb, `blockedUsers/${uid}/${strangerUid}`), true);
  await writeSecurityLog(uid, 'user_blocked', `Blocked stranger in future matches`);
}
