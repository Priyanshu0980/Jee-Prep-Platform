import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowLeft, CalendarOff, Lock, Loader2, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { useAuth } from '../../hooks/useAuth';
import { isGoogleOAuthFlagged, isInviteOnlyEnabled } from '../../lib/supabase/client';

export function GoogleOfficialMark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function AuthPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { supabaseReady, signInWithGoogle } = useAuth();

  const handleGoogleSignIn = async () => {
    setError(null);

    if (!supabaseReady) {
      setError(
        'Backend not connected yet: add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY for your Supabase project before signing in.',
      );
      return;
    }

    if (!isGoogleOAuthFlagged) {
      setError(
        'Google OAuth provider setup is marked incomplete (VITE_GOOGLE_OAUTH_ENABLED=false). Configure Google Client ID & Secret in Supabase Dashboard -> Authentication -> Providers -> Google, then set VITE_GOOGLE_OAUTH_ENABLED=true.',
      );
      return;
    }

    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Google sign-in.');
      setBusy(false);
    }
  };

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[var(--bg-primary)] px-4 py-10">
      <div
        className="pointer-events-none absolute -top-32 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(52,120,246,0.16),transparent_68%)]"
        aria-hidden="true"
      />

      <div className="relative z-10 mb-6 w-full max-w-md">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to CanonEvent
        </Link>
      </div>

      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
        className="ce-surface-card relative z-10 w-full max-w-md rounded-3xl p-7 sm:p-9"
      >
        <BrandLogo size={36} animated />

        <h1 className="mt-6 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Sign in to CanonEvent
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
          Track. Analyse. Improve. Continue with Google to open your private JEE preparation command centre.
        </p>

        {isInviteOnlyEnabled && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[var(--accent-electric)]/30 bg-[var(--accent-soft)] px-3 py-2 text-xs text-[var(--accent-cyan)]">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>Private invite-only beta · Owner provisioning &amp; invited Google accounts supported.</span>
          </div>
        )}

        {(!supabaseReady || !isGoogleOAuthFlagged) && (
          <div className="mt-4 rounded-xl border border-amber-400/25 bg-amber-400/10 p-3.5 text-xs leading-relaxed text-amber-200">
            <p className="font-semibold text-amber-100">External backend & OAuth setup pending</p>
            <p className="mt-1">
              Connect your Supabase project in <code className="font-mono-num">.env.local</code> and enable Google OAuth
              using <code className="font-mono-num">SUPABASE_SETUP.md</code> and{' '}
              <code className="font-mono-num">GOOGLE_OAUTH_SETUP.md</code>.
            </p>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs leading-relaxed text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-6">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={busy}
            aria-busy={busy}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 text-sm font-semibold text-slate-900 shadow-sm transition-all hover:bg-slate-50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-65"
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin text-slate-700" /> : <GoogleOfficialMark size={20} />}
            <span>{busy ? 'Redirecting to Google...' : 'Continue with Google'}</span>
          </button>
        </div>

        <div className="mt-6 space-y-2.5 border-t border-[var(--border-subtle)] pt-5 text-xs text-[var(--text-secondary)]">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-cyan)]" />
            <span>PKCE-verified Google session with per-user Row Level Security isolation.</span>
          </div>
          <div className="flex items-start gap-2.5">
            <CalendarOff className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-fg)]" />
            <span>
              Google sign-in only requests basic identity (name, email, picture). Google Calendar requires separate
              explicit consent in Settings.
            </span>
          </div>
          <p className="pt-2 text-[11px] text-[var(--text-muted)]">
            By continuing, you agree to our{' '}
            <Link to="/terms" className="text-[var(--accent-fg)] hover:underline">
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link to="/privacy" className="text-[var(--accent-fg)] hover:underline">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </motion.section>
    </main>
  );
}
