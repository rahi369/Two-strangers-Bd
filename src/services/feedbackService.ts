import { ref, push, set } from 'firebase/database';
import { rtdb } from '../firebase';
import { ensureAnonymousSession } from './presenceService';
import type { FeedbackRecord } from '../types/chat';

export async function submitFeedback(
  category: FeedbackRecord['category'],
  message: string
): Promise<string> {
  if (!rtdb) {
    throw new Error('FIREBASE_NOT_CONFIGURED');
  }
  const uid = await ensureAnonymousSession();
  const feedbackRef = ref(rtdb, 'feedback');
  const newRef = push(feedbackRef);
  const id = newRef.key || `fb_${Date.now()}`;

  await set(newRef, {
    id,
    uid,
    category,
    message: message.trim().slice(0, 1500),
    createdAt: Date.now(),
  } satisfies FeedbackRecord);

  return id;
}
