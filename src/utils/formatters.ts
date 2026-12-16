export const MAX_MESSAGE_LENGTH = 1000;

export function formatTime(timestamp: number): string {
  if (!timestamp) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

export function formatDateTime(timestamp: number): string {
  if (!timestamp) return '';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

export function sanitizeMessageText(raw: string): string {
  return raw.trim().slice(0, MAX_MESSAGE_LENGTH);
}

export function generateMatchId(uidA: string, uidB: string): string {
  const sorted = [uidA, uidB].sort();
  const rand = Math.random().toString(36).slice(2, 8);
  return `m_${Date.now()}_${sorted[0].slice(0, 6)}_${sorted[1].slice(0, 6)}_${rand}`;
}

export function maskUid(uid: string): string {
  if (!uid) return 'anon';
  if (uid.length <= 8) return uid;
  return `${uid.slice(0, 4)}…${uid.slice(-4)}`;
}
