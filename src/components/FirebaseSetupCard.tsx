import { Link } from 'react-router-dom';
import { Database, ExternalLink, AlertTriangle } from 'lucide-react';

interface FirebaseSetupCardProps {
  onStartOfflineAiDemo?: () => void;
  compact?: boolean;
}

export function FirebaseSetupCard({ onStartOfflineAiDemo, compact = false }: FirebaseSetupCardProps) {
  return (
    <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 sm:p-8 text-left space-y-5">
      <div className="flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-xl bg-[#FF5575]/15 text-[#FF5575] flex items-center justify-center shrink-0">
          <AlertTriangle className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-[#0A1B15] dark:text-[#F2F7F4]">
            Firebase Configuration Required for Real-Time Chat
          </h2>
          <p className="text-sm text-[#4C6358] dark:text-[#91A59B] font-bangla">
            রিয়েল-টাইম হিউম্যান ম্যাচিং ও লাইভ চ্যাট চালু করতে আপনার ফ্রি Firebase Spark Plan প্রোজেক্টের
            Configuration যুক্ত করতে হবে। কোনো ফেক ডাটাবেজ বা ফেক ইউজার ব্যবহার করা হয়নি।
          </p>
        </div>
      </div>

      {!compact && (
        <ol className="space-y-2.5 text-sm text-[#4C6358] dark:text-[#91A59B] list-decimal list-inside">
          <li>
            Firebase Console থেকে নতুন প্রোজেক্ট তৈরি করুন (Spark Free Plan) এবং{' '}
            <strong className="text-[#0A1B15] dark:text-[#F2F7F4]">Anonymous Authentication</strong>{' '}
            চালু করুন।
          </li>
          <li>
            <strong className="text-[#0A1B15] dark:text-[#F2F7F4]">Realtime Database</strong> তৈরি করে{' '}
            <code className="font-mono-tabular text-xs px-1.5 py-0.5 rounded bg-black/20 text-[#20B889]">
              database.rules.json
            </code>{' '}
            নিয়মগুলো Publish করুন।
          </li>
          <li>
            <code className="font-mono-tabular text-xs px-1.5 py-0.5 rounded bg-black/20 text-[#20B889]">
              .env
            </code>{' '}
            ফাইলে নিচের ৭টি ফ্রি Firebase Web App ভেরিয়েবল বসান (কোনো Paid API বা Billing লাগবে না):
            <div className="mt-2 p-3 rounded-xl bg-black/25 border border-[var(--border-subtle)] font-mono-tabular text-[11px] text-[#20B889] space-y-0.5 overflow-x-auto">
              <div>VITE_FIREBASE_API_KEY</div>
              <div>VITE_FIREBASE_AUTH_DOMAIN</div>
              <div>VITE_FIREBASE_DATABASE_URL</div>
              <div>VITE_FIREBASE_PROJECT_ID</div>
              <div>VITE_FIREBASE_STORAGE_BUCKET</div>
              <div>VITE_FIREBASE_MESSAGING_SENDER_ID</div>
              <div>VITE_FIREBASE_APP_ID</div>
            </div>
          </li>
        </ol>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        {onStartOfflineAiDemo && (
          <button
            type="button"
            onClick={onStartOfflineAiDemo}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#20B889] hover:bg-[#199e75] text-[#06130F] font-semibold text-sm transition-colors cursor-pointer"
          >
            Try Scripted AI Demo (Local Preview)
          </button>
        )}
        <Link
          to="/help"
          className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] hover:border-[#20B889]/50 text-sm font-medium text-[#0A1B15] dark:text-[#F2F7F4] inline-flex items-center gap-2 transition-colors"
        >
          <Database className="w-4 h-4 text-[#20B889]" />
          <span>Full Setup Guide (বাংলা)</span>
          <ExternalLink className="w-3.5 h-3.5 opacity-60" />
        </Link>
      </div>
    </div>
  );
}
