import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { TopBar } from '../components/TopBar';
import { Footer } from '../components/Footer';
import { FirebaseSetupCard } from '../components/FirebaseSetupCard';
import { useApp } from '../context/AppContext';

export function HomePage() {
  const navigate = useNavigate();
  const { onlineCount, firebaseReady, authError, rulesAccepted, settings } = useApp();

  const handleStartChatting = () => {
    navigate(rulesAccepted ? '/chat' : '/rules');
  };

  return (
    <div className="min-h-dvh flex flex-col bg-dotted-canvas">
      <TopBar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-5 sm:px-6 py-12 sm:py-16 flex flex-col items-center justify-center text-center gap-8">
        {settings.maintenanceMode && (
          <div className="w-full rounded-2xl bg-[#FF5575]/10 border border-[#FF5575]/30 px-4 py-3 text-sm text-[#FF5575]">
            Scheduled maintenance is active. Some matching features may be paused.
          </div>
        )}

        {/* Overlapping Green & Pink Brand Circles */}
        <div className="relative h-14 flex items-center justify-center" aria-hidden="true">
          <div className="w-10 h-10 rounded-full bg-[#20B889] -mr-3 opacity-95" />
          <div className="w-10 h-10 rounded-full bg-[#FF5575] -ml-3 opacity-90" />
        </div>

        {/* Real Online Counter */}
        <div className="inline-flex items-center gap-2 text-sm text-[#4C6358] dark:text-[#91A59B]">
          {firebaseReady ? (
            <>
              <span
                className={`w-2 h-2 rounded-full ${
                  authError
                    ? 'bg-[#FF5575]'
                    : onlineCount > 0
                      ? 'bg-[#20B889]'
                      : 'bg-[#91A59B]/50'
                }`}
                aria-hidden="true"
              />
              <span className="font-mono-tabular font-semibold text-[#0A1B15] dark:text-[#F2F7F4]">
                {onlineCount}
              </span>
              <span>
                {authError
                  ? 'online · Firebase Auth restricted'
                  : onlineCount === 1
                    ? 'person online'
                    : 'people online'}
              </span>
            </>
          ) : (
            <>
              <span className="w-2 h-2 rounded-full bg-[#FF5575]" aria-hidden="true" />
              <span className="font-mono-tabular">0 online</span>
              <span aria-hidden="true">·</span>
              <span>Firebase setup needed</span>
            </>
          )}
        </div>

        {/* Primary Heading & Bilingual Subtitle */}
        <div className="space-y-4">
          <h1
            className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.12] text-[#0A1B15] dark:text-[#F2F7F4]"
            style={{ textWrap: 'balance' }}
          >
            Talk to one random stranger.
          </h1>
          <p className="text-lg sm:text-xl font-medium text-[#20B889] font-bangla">
            একজন অচেনা মানুষের সাথে কথা বলুন।
          </p>
          <p className="text-sm sm:text-base text-[#4C6358] dark:text-[#91A59B] max-w-md mx-auto leading-relaxed">
            Text only. No signup. Type in Bangla or English.
          </p>
        </div>

        {/* Primary Action */}
        <div className="pt-1">
          <button
            type="button"
            onClick={handleStartChatting}
            className="min-h-[54px] px-8 py-3.5 rounded-2xl bg-[#20B889] hover:bg-[#199e75] active:scale-[0.98] text-[#06130F] font-bold text-base inline-flex items-center gap-2.5 transition-all cursor-pointer shadow-lg shadow-[#20B889]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20B889]"
          >
            <span>Start Chatting</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>

        {/* Clean Zero-History & No-Signup Indicators */}
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-xs sm:text-sm text-[#4C6358] dark:text-[#91A59B]">
          <span>No signup, no profile</span>
          <span aria-hidden="true">·</span>
          <span>Temporary chats</span>
          <span aria-hidden="true">·</span>
          <span>Zero history</span>
        </div>

        {firebaseReady && authError && (
          <div className="w-full max-w-xl rounded-2xl bg-[var(--bg-card)] border border-[#FF5575]/40 p-5 text-left space-y-3">
            <div className="text-sm font-semibold text-[#FF5575]">
              Firebase Authentication Issue
            </div>
            <p className="text-xs text-[#4C6358] dark:text-[#91A59B] leading-relaxed break-words">
              {authError}
            </p>
            <button
              type="button"
              onClick={() => navigate('/rules?demo=1')}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#20B889] hover:bg-[#199e75] text-[#06130F] font-semibold text-xs transition-colors cursor-pointer"
            >
              Try AI Demo Without Firebase
            </button>
          </div>
        )}

        {!firebaseReady && (
          <div className="w-full pt-4">
            <FirebaseSetupCard compact onStartOfflineAiDemo={() => navigate('/rules?demo=1')} />
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
