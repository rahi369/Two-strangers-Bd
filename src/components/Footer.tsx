import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="w-full border-t border-[var(--border-subtle)] mt-auto">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#4C6358] dark:text-[#91A59B]">
        <div className="flex items-center gap-2 text-center sm:text-left">
          <span className="font-medium text-[#0A1B15] dark:text-[#F2F7F4]">TWO STRANGERS BD</span>
          <span aria-hidden="true">·</span>
          <span>twostrangersbd.kesug.com</span>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap items-center justify-center gap-5">
          <Link to="/privacy" className="hover:text-[#20B889] transition-colors whitespace-nowrap">
            Privacy Policy
          </Link>
          <Link to="/terms" className="hover:text-[#20B889] transition-colors whitespace-nowrap">
            Terms of Service
          </Link>
          <Link to="/help" className="hover:text-[#20B889] transition-colors whitespace-nowrap">
            Help
          </Link>
          <Link to="/feedback" className="hover:text-[#20B889] transition-colors whitespace-nowrap">
            Feedback
          </Link>
          <Link to="/admin" className="hover:text-[#20B889] transition-colors whitespace-nowrap">
            Admin
          </Link>
        </nav>
      </div>
    </footer>
  );
}
