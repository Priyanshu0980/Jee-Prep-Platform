import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { OrbitLoader } from '../../components/ui/OrbitLoader';
import { supabase } from '../../lib/supabase/client';
import { pullUserSnapshotFromSupabase } from '../../lib/offline/syncEngine';

export function AuthCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState<'processing' | 'error'>('processing');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;

    async function handleCallback() {
      if (!supabase) {
        if (active) {
          setStatus('error');
          setErrorMsg('Supabase is not configured in this environment.');
        }
        return;
      }

      const errParam = searchParams.get('error_description') || searchParams.get('error');
      if (errParam) {
        if (active) {
          setStatus('error');
          setErrorMsg(errParam);
        }
        return;
      }

      const code = searchParams.get('code');
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          if (active) {
            setStatus('error');
            setErrorMsg(error.message);
          }
          return;
        }
      }

      const { data } = await supabase.auth.getSession();
      if (!active) return;

      const user = data.session?.user;
      if (!user) {
        setStatus('error');
        setErrorMsg('Google authentication session could not be verified. Please try signing in again.');
        return;
      }

      await pullUserSnapshotFromSupabase(user.id).catch(() => {});
      const { data: profileRow } = await supabase
        .from('profiles')
        .select('onboarding_completed')
        .eq('id', user.id)
        .maybeSingle();

      if (!active) return;
      navigate(profileRow?.onboarding_completed ? '/app' : '/onboarding', { replace: true });
    }

    void handleCallback();
    return () => {
      active = false;
    };
  }, [navigate, searchParams]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg-primary)] px-4">
      <div className="ce-surface-card w-full max-w-md rounded-3xl p-7 text-center">
        <div className="flex justify-center">
          <BrandLogo size={34} />
        </div>

        {status === 'processing' ? (
          <div className="mt-4">
            <OrbitLoader label="Verifying your Google session & syncing workspace..." />
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h1 className="font-display text-lg font-bold text-[var(--text-primary)]">Sign-in could not be completed</h1>
            <p className="text-sm text-[var(--text-secondary)]">{errorMsg}</p>
            <Link
              to="/auth"
              className="inline-flex items-center justify-center rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-electric)]"
            >
              Return to sign in
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
