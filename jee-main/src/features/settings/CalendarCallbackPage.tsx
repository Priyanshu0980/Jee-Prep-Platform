import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { exchangeCalendarCode } from '../../services/calendarService';

export function CalendarCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = searchParams.get('code');
    const err = searchParams.get('error');
    if (err) {
      setError(`Google Calendar authorization was cancelled: ${err}`);
      return;
    }
    if (!code) {
      setError('Missing authorization code from Google.');
      return;
    }

    const redirectUri = `${window.location.origin}/calendar/callback`;
    exchangeCalendarCode(code, redirectUri)
      .then(() => {
        navigate('/app/settings?tab=integrations', { replace: true });
      })
      .catch((e) => {
        setError(e instanceof Error ? e.message : 'Failed to connect Google Calendar.');
      });
  }, [navigate, searchParams]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-base)] px-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-center">
        {error ? (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[var(--bad)]">Calendar Connection Failed</h2>
            <p className="text-sm text-[var(--text-secondary)]">{error}</p>
            <button
              type="button"
              onClick={() => navigate('/app/settings?tab=integrations')}
              className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white"
            >
              Back to Settings
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 py-6">
            <Loader2 className="h-8 w-8 animate-spin text-[var(--accent)]" />
            <p className="text-sm text-[var(--text-secondary)]">Connecting Google Calendar...</p>
          </div>
        )}
      </div>
    </div>
  );
}
