import { TopBar } from '../components/TopBar';
import { Footer } from '../components/Footer';

export function PrivacyPage() {
  return (
    <div className="min-h-dvh flex flex-col bg-dotted-canvas">
      <TopBar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
        <div className="space-y-2">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Privacy Policy</h1>
          <p className="text-sm text-[#4C6358] dark:text-[#91A59B]">
            Effective Date: December 2026 · TWO STRANGERS BD (twostrangersbd.kesug.com)
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 sm:p-8 space-y-6 text-sm leading-relaxed text-[#4C6358] dark:text-[#91A59B]">
          <section className="space-y-2">
            <h2 className="text-base font-semibold text-[#0A1B15] dark:text-[#F2F7F4]">
              1. Anonymous Chatting & Firebase Session ID
            </h2>
            <p>
              Two Strangers BD does not require your name, email address, phone number, or social
              media login. When you click Start Chatting, Firebase Anonymous Authentication assigns a
              temporary random internal session ID (UID) solely to route messages between two
              participants and enforce room security rules. This UID is never displayed publicly to
              other users.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-[#0A1B15] dark:text-[#F2F7F4]">
              2. Chat Data Processing & Temporary Storage
            </h2>
            <p className="font-bangla">
              চ্যাটের মেসেজগুলো রিয়েল-টাইম ডেলিভারির জন্য Firebase Realtime Database-এর মাধ্যমে প্রসেস
              হয়। কোনো প্রোফাইল বা পাবলিক হিস্ট্রি তৈরি হয় না। সেশন শেষ হলে সাধারণ ব্যবহারকারীর জন্য চ্যাট
              অ্যাক্সেস বন্ধ হয়ে যায়।
            </p>
            <p>
              Messages are transmitted through Firebase Realtime Database strictly to the two
              authorized participants of the active chat room. Do not share sensitive personal data
              (passwords, addresses, financial details, phone numbers) in chat.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-[#0A1B15] dark:text-[#F2F7F4]">
              3. Moderation, Reporting & Data Retention Period
            </h2>
            <p>
              If a user submits an abuse/safety report, a snapshot of recent messages from that
              session, the match ID, timestamp, and reason are saved to our moderation queue so
              authorized Admins can review violations and prevent abuse.
            </p>
            <p>
              <strong>Retention Period:</strong> Moderation reports, chat transcripts flagged for
              safety review, and security audit logs are retained for up to{' '}
              <strong className="text-[#0A1B15] dark:text-[#F2F7F4]">7 days</strong> (or as
              configured in Admin Retention Settings) and deleted thereafter unless required for
              ongoing abuse prevention or legal compliance.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-[#0A1B15] dark:text-[#F2F7F4]">
              4. IP Address Processing
            </h2>
            <p>
              Our frontend application does <strong>not</strong> collect, inspect, or store your IP
              address in Firebase Realtime Database. However, standard underlying infrastructure
              (Google Firebase Authentication, Realtime Database, and your web host) processes
              network IP addresses temporarily at the transport layer for security, DDoS protection,
              and connection routing according to Google&apos;s Privacy Policy.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-[#0A1B15] dark:text-[#F2F7F4]">
              5. Admin Access
            </h2>
            <p>
              Authorized Administrators authenticated via Firebase Email/Password and verified against
              our database allowlist may inspect active session counts, security logs, and reported
              chat transcripts strictly for platform safety and abuse moderation. Regular visitors
              can never view another person&apos;s chat or reports.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-[#0A1B15] dark:text-[#F2F7F4]">
              6. Your Privacy Rights
            </h2>
            <p>
              You may stop using the service and close your browser tab at any time to terminate
              your anonymous presence. You may also block any stranger at any time, or submit
              feedback/inquiries via the Feedback page.
            </p>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
