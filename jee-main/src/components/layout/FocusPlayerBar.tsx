import { Pause, Play, RotateCcw, Square, Timer } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useFocusTimer } from '../../hooks/useFocusTimer';
import { formatDurationHms } from '../../lib/analytics/calculations';

const SUBJECT_COLOR: Record<string, string> = {
  Physics: 'var(--phys)',
  Chemistry: 'var(--chem)',
  Mathematics: 'var(--math)',
};

export function FocusPlayerBar() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { timer, elapsedSeconds, remainingSeconds, start, pause, stopAndSave, reset } = useFocusTimer(
    user?.id,
  );

  const displaySeconds = remainingSeconds !== null ? remainingSeconds : elapsedSeconds;
  const hasElapsed = elapsedSeconds > 0 || timer.isRunning;

  return (
    <aside
      aria-label="Persistent focus timer"
      className="fixed bottom-16 left-0 right-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/95 px-3 py-2 backdrop-blur-md md:bottom-0 md:px-6 md:py-2.5"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        {/* Left: Subject & Chapter indicator (Spotify-inspired track info) */}
        <button
          type="button"
          onClick={() => navigate('/app/focus')}
          className="flex min-w-0 items-center gap-3 rounded-xl px-2 py-1 text-left transition hover:bg-[var(--bg-subtle)]"
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]"
            style={{ color: SUBJECT_COLOR[timer.subject] || 'var(--accent)' }}
          >
            <Timer className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: SUBJECT_COLOR[timer.subject] || 'var(--accent)' }}
              />
              <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                {timer.chapterName || timer.subject}
              </span>
              {timer.isRunning && (
                <span className="hidden rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400 sm:inline-block">
                  ACTIVE
                </span>
              )}
            </div>
            <div className="truncate text-xs text-[var(--text-secondary)]">
              {timer.subject} · {timer.studyType} ·{' '}
              {timer.mode === 'stopwatch' ? 'Stopwatch' : `${timer.targetMinutes}m Block`}
            </div>
          </div>
        </button>

        {/* Center/Right: Playback-style timer controls */}
        <div className="flex items-center gap-2 sm:gap-3">
          <span
            data-testid="focus-bar-clock"
            className="font-mono-num text-base font-bold text-[var(--text-primary)] sm:text-lg"
          >
            {formatDurationHms(displaySeconds)}
          </span>

          <button
            type="button"
            onClick={() => (timer.isRunning ? void pause() : void start())}
            aria-label={timer.isRunning ? 'Pause study timer' : 'Start study timer'}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow-sm transition hover:bg-[var(--accent-hover)]"
          >
            {timer.isRunning ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
          </button>

          {hasElapsed && (
            <>
              <button
                type="button"
                onClick={() => void stopAndSave()}
                aria-label="Stop and save study session"
                title="Stop & save session"
                className="flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
              >
                <Square className="h-3.5 w-3.5 fill-current text-[var(--bad)]" />
                <span className="hidden sm:inline">Finish</span>
              </button>
              <button
                type="button"
                onClick={() => void reset()}
                aria-label="Reset study timer"
                title="Reset timer"
                className="hidden h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] sm:flex"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}
