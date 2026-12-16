import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, ArrowLeft, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { FirebaseSetupCard } from '../components/FirebaseSetupCard';
import { useApp } from '../context/AppContext';
import { checkIsAdmin, loginAdminWithEmail, loginAdminWithGoogle } from '../services/adminService';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const { firebaseReady, uid, isAnonymous } = useApp();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (firebaseReady && uid && !isAnonymous) {
      checkIsAdmin(uid).then((ok) => {
        if (ok) navigate('/admin', { replace: true });
      });
    }
  }, [firebaseReady, uid, isAnonymous, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await loginAdminWithEmail(email, password);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await loginAdminWithGoogle();
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google admin sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-dotted-canvas p-4 sm:p-6">
      <div className="max-w-md w-full mx-auto my-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 text-xs text-[#91A59B] hover:text-[#20B889]">
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Site</span>
          </Link>
          <BrandLogo compact />
        </div>

        {!firebaseReady ? (
          <FirebaseSetupCard />
        ) : (
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#20B889]">
                <ShieldCheck className="w-4 h-4" />
                <span>Restricted Moderation Console</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight">Admin Sign In</h1>
              <p className="text-xs text-[#4C6358] dark:text-[#91A59B] leading-relaxed">
                Requires Firebase Email/Password or Google authentication and an authorized UID
                entry in <code className="font-mono-tabular">/admins/&#123;uid&#125;</code> enforced
                by database security rules.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="admin-email" className="block text-xs font-medium">
                  Admin Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@twostrangersbd.kesug.com"
                  className="w-full min-h-[44px] rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3.5 text-sm focus:outline-none focus:border-[#20B889]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-password" className="block text-xs font-medium">
                  Password
                </label>
                <input
                  id="admin-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3.5 text-sm focus:outline-none focus:border-[#20B889]"
                />
              </div>

              {error && (
                <div className="rounded-xl bg-[#FF5575]/10 border border-[#FF5575]/30 px-3.5 py-2.5 text-xs text-[#FF5575] break-words">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] rounded-xl bg-[#20B889] hover:bg-[#199e75] text-[#06130F] font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>{loading ? 'Verifying...' : 'Sign In to Admin Panel'}</span>
              </button>
            </form>

            <div className="relative flex items-center justify-center">
              <div className="border-t border-[var(--border-subtle)] w-full" />
              <span className="px-3 text-[11px] text-[#91A59B] bg-[var(--bg-card)] shrink-0">
                OR
              </span>
              <div className="border-t border-[var(--border-subtle)] w-full" />
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleSignIn}
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] hover:border-[#20B889]/60 text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer transition-colors"
            >
              <span>Sign In with Google (Admin UID)</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
