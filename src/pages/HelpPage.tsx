import { TopBar } from '../components/TopBar';
import { Footer } from '../components/Footer';

export function HelpPage() {
  return (
    <div className="min-h-dvh flex flex-col bg-dotted-canvas">
      <TopBar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
        <div className="space-y-2">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Help & Setup Guide</h1>
          <p className="text-sm text-[#4C6358] dark:text-[#91A59B] font-bangla">
            ব্যবহার নির্দেশিকা এবং ফ্রি Firebase Spark Plan সেটআপ তথ্য
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 sm:p-8 space-y-6 text-sm leading-relaxed text-[#4C6358] dark:text-[#91A59B]">
          <section className="space-y-2">
            <h2 className="text-base font-semibold text-[#0A1B15] dark:text-[#F2F7F4]">
              How Matching Works (কীভাবে কাজ করে)
            </h2>
            <p className="font-bangla">
              Start Chatting চাপলে সিস্টেম প্রথম ৩০ সেকেন্ড শুধুমাত্র বাস্তব মানুষের জন্য অপেক্ষা করে। অন্য
              কোনো মানুষ অনলাইনে থাকলে সাথে সাথে ১-অন-১ চ্যাট রুম তৈরি হয়। ৩০ সেকেন্ডের মধ্যে কেউ না
              থাকলে স্বয়ংক্রিয়ভাবে AI Demo চালু হয় (স্পষ্ট লেবেলসহ)। নিচের Next বাটন চাপলে আবার নতুন
              রিয়েল মানুষের খোঁজ শুরু হবে।
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-[#0A1B15] dark:text-[#F2F7F4]">
              Firebase Spark Plan Setup (বাংলা গাইড)
            </h2>
            <ol className="list-decimal list-inside space-y-2 font-bangla">
              <li>
                <strong>Firebase Console:</strong> console.firebase.google.com-এ গিয়ে নতুন ফ্রি
                প্রোজেক্ট তৈরি করুন (Spark Plan, কোনো কার্ড বা Billing লাগবে না)।
              </li>
              <li>
                <strong>Authentication চালু করুন:</strong> Build → Authentication → Sign-in method-এ
                গিয়ে <strong>Anonymous</strong> এবং অ্যাডমিনের জন্য <strong>Email/Password</strong>{' '}
                Enable করুন।
              </li>
              <li>
                <strong>Realtime Database তৈরি করুন:</strong> Build → Realtime Database → Create
                Database (Start in locked mode দিয়ে শুরু করে <code>database.rules.json</code>-এর
                নিয়মগুলো Rules ট্যাবে পেস্ট করে Publish করুন)।
              </li>
              <li>
                <strong>৭টি Web App Variable যুক্ত করুন:</strong> Project Settings → Your Apps → Web
                থেকে কনফিগ নিয়ে <code>.env</code> ফাইলে বসান:{' '}
                <code>VITE_FIREBASE_API_KEY</code>, <code>VITE_FIREBASE_AUTH_DOMAIN</code>,{' '}
                <code>VITE_FIREBASE_DATABASE_URL</code>, <code>VITE_FIREBASE_PROJECT_ID</code>,{' '}
                <code>VITE_FIREBASE_STORAGE_BUCKET</code>,{' '}
                <code>VITE_FIREBASE_MESSAGING_SENDER_ID</code>, <code>VITE_FIREBASE_APP_ID</code>।
              </li>
              <li>
                <strong>Admin UID যুক্ত করুন:</strong> Authentication → Users-এ অ্যাডমিন ইমেইল
                তৈরি করে তার UID কপি করুন এবং Realtime Database-এ{' '}
                <code>/admins/&lt;ADMIN_UID&gt;: true</code> সেট করুন।
              </li>
            </ol>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-[#0A1B15] dark:text-[#F2F7F4]">
              Spark Plan Security & Architecture Transparency
            </h2>
            <p>
              Because Firebase Spark Plan does not include Cloud Functions, matchmaking uses
              client-side Realtime Database transactions combined with strict RTDB Security Rules (
              <code className="font-mono-tabular text-xs">database.rules.json</code>). While RTDB
              rules isolate chat rooms to two participants and restrict admin/report nodes to the{' '}
              <code className="font-mono-tabular text-xs">/admins</code> allowlist, client-side
              matchmaking cannot provide the same server-authoritative anti-spam guarantees as
              server-side Cloud Functions on the Blaze plan.
            </p>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
