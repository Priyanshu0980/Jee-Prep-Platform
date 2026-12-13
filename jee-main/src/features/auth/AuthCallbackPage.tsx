import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { useAuth } from '../../hooks/useAuth';

export function AuthCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { updatePassword } = useAuth();
  const [status, setStatus] = useState<'processing' | 'recovery' | 'error'>('processing');
  const [errorMsg, setErrorMsg] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    let active = true;

    async function handleCallback() {
      if (!supabase) {
        if (active) {
          setStatus('error');
          setErrorMsg('Supabase is not configured.');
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

      if (searchParams.get('type') === 'recovery' || window.location.hash.includes('type=recovery')) {
        if (active) setStatus('recovery');
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (!active) return;

      if (data.session) {
        navigate('/app', { replace: true });
      } else {
        setStatus('error');
        setErrorMsg('Session could not be verified. Please sign in again.');
      }
    }

    void handleCallback();
    return () => {
      active = false;
    };
  }, [navigate, searchParams]);

  const handleSaveNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updatePassword(newPassword);
      navigate('/app', { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update password.');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-base)] px-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-center">
        {status === 'processing' && (
          <div className="flex flex-col items-center gap-3 py-6">
            <Loader2 className="h-8 w-8 animate-spin text-[var(--accent)]" />
            <p className="text-sm text-[var(--text-secondary)]">Completing authentication...</p>
          </div>
        )}

        {status === 'recovery' && (
          <form onSubmit={handleSaveNewPassword} className="space-y-4 text-left">
            <h2 className="font-display text-xl font-bold">Set a new password</h2>
            {errorMsg && <p className="text-xs text-[var(--bad)]">{errorMsg}</p>}
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 py-2.5 text-sm"
            />
            <button type="submit" className="w-full rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white">
              Update password &amp; continue
            </button>
          </form>
        )}

        {status === 'error' && (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[var(--bad)]">Authentication Error</h2>
            <p className="text-sm text-[var(--text-secondary)]">{errorMsg}</p>
            <button
              type="button"
              onClick={() => navigate('/auth')}
              className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white"
            >
              Return to sign in
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
