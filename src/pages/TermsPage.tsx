import { TopBar } from '../components/TopBar';
import { Footer } from '../components/Footer';

export function TermsPage() {
  return (
    <div className="min-h-dvh flex flex-col bg-dotted-canvas">
      <TopBar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
        <div className="space-y-2">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Terms of Service</h1>
          <p className="text-sm text-[#4C6358] dark:text-[#91A59B]">
            TWO STRANGERS BD · twostrangersbd.kesug.com
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 sm:p-8 space-y-6 text-sm leading-relaxed text-[#4C6358] dark:text-[#91A59B]">
          <section className="space-y-2">
            <h2 className="text-base font-semibold text-[#0A1B15] dark:text-[#F2F7F4]">
              1. Eligibility (18+)
            </h2>
            <p>
              You must be at least 18 years old to use Two Strangers BD. By checking the
              confirmation box on the Rules page, you declare that you meet this age requirement.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-[#0A1B15] dark:text-[#F2F7F4]">
              2. Acceptable Use & Prohibited Conduct
            </h2>
            <p>
              You agree not to engage in harassment, hate speech, threats, sexual solicitation,
              non-consensual explicit content, impersonation, spam, phishing, automated bots, or
              sharing illegal material. Violations may result in immediate session termination and
              blocking.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-[#0A1B15] dark:text-[#F2F7F4]">
              3. AI Demo Stranger Disclosure
            </h2>
            <p>
              When no real human stranger is available in the queue within 30 seconds, the platform
              may connect you to a clearly labeled AI Demo session so you can chat right away. AI
              conversations are always identified as AI and are separate from human sessions.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-[#0A1B15] dark:text-[#F2F7F4]">
              4. Disclaimer & Availability
            </h2>
            <p>
              Two Strangers BD is provided &ldquo;as is&rdquo; on a free tier without uptime
              guarantees. You are solely responsible for your interactions and must exercise caution
              when communicating with strangers online.
            </p>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
