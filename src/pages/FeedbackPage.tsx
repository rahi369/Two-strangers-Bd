import React, { useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { TopBar } from '../components/TopBar';
import { Footer } from '../components/Footer';
import { FirebaseSetupCard } from '../components/FirebaseSetupCard';
import { useApp } from '../context/AppContext';
import { submitFeedback } from '../services/feedbackService';
import type { FeedbackRecord } from '../types/chat';

export function FeedbackPage() {
  const { firebaseReady } = useApp();
  const [category, setCategory] = useState<FeedbackRecord['category']>('general');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setError(null);
    setSubmitting(true);
    try {
      await submitFeedback(category, message);
      setSubmitted(true);
      setMessage('');
    } catch (err) {
      setError(
        err instanceof Error && err.message === 'FIREBASE_NOT_CONFIGURED'
          ? 'Firebase is not configured yet. Connect Firebase to submit feedback.'
          : 'Could not submit feedback. Please check your connection.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-dotted-canvas">
      <TopBar />

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
        <div className="space-y-2">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Feedback</h1>
          <p className="text-sm sm:text-base text-[#4C6358] dark:text-[#91A59B] font-bangla">
            আপনার মতামত, বাগ রিপোর্ট বা নতুন ফিচারের পরামর্শ জানান।
          </p>
        </div>

        {!firebaseReady && <FirebaseSetupCard compact />}

        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 sm:p-8">
          {submitted ? (
            <div className="py-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#20B889]/15 text-[#20B889] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-semibold">Thank you for your feedback</h2>
              <p className="text-sm text-[#4C6358] dark:text-[#91A59B]">
                Your message has been saved securely to our review queue.
              </p>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#20B889] text-[#06130F] font-semibold text-sm cursor-pointer"
              >
                Send Another Note
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium">Category</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'general', label: 'General' },
                      { id: 'bug', label: 'Bug Report' },
                      { id: 'safety', label: 'Safety' },
                      { id: 'feature', label: 'Suggestion' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCategory(item.id)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                        category === item.id
                          ? 'bg-[#20B889]/15 border-[#20B889] text-[#20B889]'
                          : 'border-[var(--border-subtle)] text-[#4C6358] dark:text-[#91A59B]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="feedback-msg" className="block text-sm font-medium">
                  Message (Bangla or English)
                </label>
                <textarea
                  id="feedback-msg"
                  rows={5}
                  maxLength={1500}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Write your feedback here..."
                  className="w-full rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-4 py-3 text-sm focus:outline-none focus:border-[#20B889]"
                />
              </div>

              {error && (
                <p className="text-xs text-[#FF5575] bg-[#FF5575]/10 rounded-xl px-4 py-2.5">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting || !message.trim() || !firebaseReady}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-[#20B889] hover:bg-[#199e75] disabled:opacity-45 text-[#06130F] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Sending...' : 'Submit Feedback'}</span>
              </button>
            </form>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
