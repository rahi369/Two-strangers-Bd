import { Link, useNavigate } from 'react-router-dom';
import { BrandLogo } from './BrandLogo';
import { useApp } from '../context/AppContext';

export function TopBar() {
  const navigate = useNavigate();
  const { rulesAccepted } = useApp();

  const handleStart = () => {
    navigate(rulesAccepted ? '/chat' : '/rules');
  };

  return (
    <header className="w-full border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-md sticky top-0 z-30">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        <Link
          to="/"
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20B889] rounded-lg"
        >
          <BrandLogo />
        </Link>

        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4C6358] dark:text-[#91A59B]"
        >
          <Link
            to="/rules"
            className="hover:text-[#0A1B15] dark:hover:text-[#F2F7F4] transition-colors whitespace-nowrap shrink-0"
          >
            Rules
          </Link>
          <Link
            to="/privacy"
            className="hover:text-[#0A1B15] dark:hover:text-[#F2F7F4] transition-colors whitespace-nowrap shrink-0"
          >
            Privacy
          </Link>
          <Link
            to="/terms"
            className="hover:text-[#0A1B15] dark:hover:text-[#F2F7F4] transition-colors whitespace-nowrap shrink-0"
          >
            Terms
          </Link>
          <Link
            to="/help"
            className="hover:text-[#0A1B15] dark:hover:text-[#F2F7F4] transition-colors whitespace-nowrap shrink-0"
          >
            Help
          </Link>
          <Link
            to="/feedback"
            className="hover:text-[#0A1B15] dark:hover:text-[#F2F7F4] transition-colors whitespace-nowrap shrink-0"
          >
            Feedback
          </Link>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleStart}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#20B889] hover:bg-[#199e75] active:scale-[0.98] text-[#06130F] font-semibold text-sm transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20B889] focus-visible:ring-offset-2 focus-visible:ring-offset-[#06130F]"
          >
            Start Chatting
          </button>
        </div>
      </div>
    </header>
  );
}
