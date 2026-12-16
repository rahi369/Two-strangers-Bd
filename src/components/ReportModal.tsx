import React, { useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import type { ReportReason } from '../types/chat';

interface ReportModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (reason: ReportReason, details: string, alsoBlock: boolean) => Promise<void>;
  isAiSession: boolean;
}

const REASONS: Array<{ value: ReportReason; label: string; labelBn: string }> = [
  { value: 'harassment', label: 'Harassment or Threats', labelBn: 'হয়রানি বা হুমকি' },
  { value: 'inappropriate', label: 'Inappropriate / Sexual Content', labelBn: 'অশালীন বা অনুপযুক্ত কথা' },
  { value: 'spam', label: 'Spam, Scam or Ads', labelBn: 'স্প্যাম, স্ক্যাম বা বিজ্ঞাপন' },
  { value: 'underage', label: 'Underage User (<18)', labelBn: '১৮ বছরের কম বয়সী' },
  {
    value: 'personal_info_solicitation',
    label: 'Asking for Phone / Social Info',
    labelBn: 'ব্যক্তিগত তথ্য চাওয়া',
  },
  { value: 'other', label: 'Other Rule Violation', labelBn: 'অন্যান্য নিয়ম ভঙ্গ' },
];

export function ReportModal({ open, onClose, onSubmit, isAiSession }: ReportModalProps) {
  const [reason, setReason] = useState<ReportReason>('harassment');
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit(reason, details, alsoBlock);
      setDetails('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FF5575]/15 text-[#FF5575] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 id="report-modal-title" className="text-lg font-semibold">
                Report Stranger
              </h2>
              <p className="text-xs text-[#4C6358] dark:text-[#91A59B]">
                Recent chat messages will be attached for safety review.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#91A59B] hover:text-[#F2F7F4] hover:bg-white/5 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#4C6358] dark:text-[#91A59B]">
              Select reason (কারণ নির্বাচন করুন)
            </label>
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {REASONS.map((item) => (
                <label
                  key={item.value}
                  className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    reason === item.value
                      ? 'border-[#FF5575] bg-[#FF5575]/10'
                      : 'border-[var(--border-subtle)] hover:border-[#20B889]/40'
                  }`}
                >
                  <div>
                    <div className="text-sm font-medium">{item.label}</div>
                    <div className="text-xs text-[#4C6358] dark:text-[#91A59B] font-bangla">
                      {item.labelBn}
                    </div>
                  </div>
                  <input
                    type="radio"
                    name="reportReason"
                    value={item.value}
                    checked={reason === item.value}
                    onChange={() => setReason(item.value)}
                    className="accent-[#FF5575] w-4 h-4"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="report-details" className="block text-xs font-medium text-[#4C6358] dark:text-[#91A59B]">
              Additional note (optional)
            </label>
            <textarea
              id="report-details"
              rows={2}
              maxLength={500}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Briefly explain what happened..."
              className="w-full rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#20B889]"
            />
          </div>

          {!isAiSession && (
            <label className="flex items-center gap-2.5 text-sm cursor-pointer select-none">
              <input
                type="checkbox"
                checked={alsoBlock}
                onChange={(e) => setAlsoBlock(e.target.checked)}
                className="w-4 h-4 accent-[#20B889] rounded"
              />
              <span>Also block this stranger from future matches</span>
            </label>
          )}

          {error && (
            <p className="text-xs text-[#FF5575] bg-[#FF5575]/10 rounded-lg px-3 py-2">{error}</p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#FF5575] hover:bg-[#e84463] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
