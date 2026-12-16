import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, ShieldAlert } from 'lucide-react';
import { TopBar } from '../components/TopBar';
import { Footer } from '../components/Footer';
import { useApp } from '../context/AppContext';

const RULES = [
  {
    code: '01. AGE 18',
    title: 'Must be 18 or older',
    desc: 'ব্যবহারকারীর বয়স কমপক্ষে ১৮ বছর হতে হবে। ১৮ বছরের নিচে এই প্ল্যাটফর্ম ব্যবহার করা নিষিদ্ধ।',
  },
  {
    code: '02. RESPECT',
    title: 'No harassment or threats',
    desc: 'অন্য কাউকে গালিগালাজ, হুমকি, বুলিং বা অসম্মানজনক আচরণ সম্পূর্ণভাবে নিষিদ্ধ।',
  },
  {
    code: '03. CLEAN',
    title: 'No inappropriate or sexual content',
    desc: 'যৌন হয়রানি, অশালীন প্রস্তাব বা অনুপযুক্ত কোনো কনটেন্ট শেয়ার করা যাবে না।',
  },
  {
    code: '04. PRIVATE',
    title: 'Protect your personal identity',
    desc: 'নিজের ফোন নম্বর, বাসার ঠিকানা, বা ফেসবুক/হোয়াটসঅ্যাপের মতো সোশ্যাল মিডিয়ার তথ্য শেয়ার করবেন না।',
  },
  {
    code: '05. NO SPAM',
    title: 'No spam, scams, or promotion',
    desc: 'যেকোনো ধরনের স্প্যাম লিংক, স্ক্যাম বা বাণিজ্যিক বিজ্ঞাপন দেওয়া নিষিদ্ধ।',
  },
  {
    code: '06. REPORT',
    title: 'Report and block rule breakers',
    desc: 'কেউ নিয়ম ভঙ্গ করলে চ্যাট মেনু থেকে সাথে সাথে Report ও Block করুন।',
  },
];

export function RulesPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { acceptRules } = useApp();
  const [checked, setChecked] = useState(false);

  const isDemoQuery = searchParams.get('demo') === '1';

  const handleProceed = () => {
    if (!checked) return;
    acceptRules();
    navigate(isDemoQuery ? '/chat?demo=1' : '/chat');
  };

  return (
    <div className="min-h-dvh flex flex-col bg-dotted-canvas">
      <TopBar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#FF5575]">
            <ShieldAlert className="w-4 h-4" />
            <span>Community Safety & Age Confirmation</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
            Before you start chatting
          </h1>
          <p className="text-sm sm:text-base text-[#4C6358] dark:text-[#91A59B] font-bangla">
            নিরাপদ ও সম্মানজনক পরিবেশ বজায় রাখতে নিচের ৬টি নিয়ম মেনে চলা বাধ্যতামূলক।
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
          {RULES.map((rule) => (
            <div key={rule.code} className="p-5 sm:px-6 space-y-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold text-[#0A1B15] dark:text-[#F2F7F4]">
                  {rule.code} — {rule.title}
                </h2>
              </div>
              <p className="text-sm text-[#4C6358] dark:text-[#91A59B] font-bangla leading-relaxed">
                {rule.desc}
              </p>
            </div>
          ))}
        </div>

        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-5">
          <label className="flex items-start gap-3.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-1 w-5 h-5 accent-[#20B889] rounded shrink-0 cursor-pointer"
            />
            <span className="text-sm sm:text-base leading-relaxed">
              I am 18 or older and agree to the rules,{' '}
              <Link to="/terms" className="text-[#20B889] underline underline-offset-4">
                Terms
              </Link>{' '}
              and{' '}
              <Link to="/privacy" className="text-[#20B889] underline underline-offset-4">
                Privacy Policy
              </Link>
              .
            </span>
          </label>

          <p className="text-xs text-[#4C6358] dark:text-[#91A59B] leading-relaxed">
            Note: Because Two Strangers BD requires no signup or government ID, this checkbox acts
            as a self-declaration rather than formal age verification. Parents/guardians should
            prevent minors from accessing 18+ anonymous chat services.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={!checked}
              onClick={handleProceed}
              className="min-h-[48px] px-7 py-3 rounded-xl bg-[#20B889] hover:bg-[#199e75] disabled:opacity-40 disabled:cursor-not-allowed text-[#06130F] font-bold text-sm inline-flex items-center gap-2 transition-all cursor-pointer"
            >
              <span>Start Chatting</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <Link
              to="/"
              className="min-h-[48px] px-5 py-3 rounded-xl border border-[var(--border-subtle)] text-sm font-medium inline-flex items-center"
            >
              Back Home
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
