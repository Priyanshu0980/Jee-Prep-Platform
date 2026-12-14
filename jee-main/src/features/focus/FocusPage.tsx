import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, Bell, BellOff, Clock, Coffee, Edit3, Pause, Play, Plus, RotateCcw, Sparkles, Square, Trash2 } from 'lucide-react';
import { Badge, Card, EmptyState } from '../../components/ui/Card';
import { useAuth } from '../../hooks/useAuth';
import { useFocusTimer } from '../../hooks/useFocusTimer';
import { useAppStore } from '../../stores/useAppStore';
import { db } from '../../lib/offline/db';
import { mutateLocalAndEnqueue } from '../../lib/offline/syncEngine';
import { formatDurationHms, formatHoursMinutes } from '../../lib/analytics/calculations';
import type { StudySession, StudyType } from '../../types/domain';

const SUBJECTS = ['Physics', 'Chemistry', 'Mathematics', 'Mock Test'];
const STUDY_TYPES: StudyType[] = ['Study', 'Practice', 'PYQs', 'Revision', 'Test', 'Analysis'];
const MODES = [
  { id: 'stopwatch' as const, label: 'Stopwatch', minutes: 0 },
  { id: 'pomodoro' as const, label: '25m Focus', minutes: 25 },
  { id: 'pomodoro' as const, label: '50m Deep', minutes: 50 },
  { id: 'custom' as const, label: '90m Exam', minutes: 90 },
];

export function FocusPage() {
  const { user } = useAuth();
  const { openMynoWithPrompt } = useAppStore();
  const {
    timer,
    elapsedSeconds,
    remainingSeconds,
    inactivityGapMinutes,
    lastCompleted,
    clearLastCompleted,
    resolveInactivityGap,
    logBreakMinutes,
    soundEnabled,
    soundVolume,
    setSoundVolume,
    toggleSound,
    start,
    pause,
    stopAndSave,
    reset,
    updateMeta,
  } = useFocusTimer(user?.id);

  const [customMinutes, setCustomMinutes] = useState(45);
  const [manualSubject, setManualSubject] = useState('Physics');
  const [manualChapter, setManualChapter] = useState('');
  const [manualType, setManualType] = useState<StudyType>('Study');
  const [manualMinutes, setManualMinutes] = useState(60);
  const [manualNotes, setManualNotes] = useState('');
  const [breakMinutes, setBreakMinutes] = useState(10);
  const [breakNotice, setBreakNotice] = useState(false);
  const [editingSession, setEditingSession] = useState<StudySession | null>(null);

  const breakLogs = useLiveQuery(
    async () => (user ? db.break_records.where('user_id').equals(user.id).and((b) => !b.deleted_at).toArray() : []),
    [user?.id],
  );

  const chapters = useLiveQuery(
    async () =>
      user
        ? db.syllabus_chapters.where('user_id').equals(user.id).and((c) => !c.deleted_at).toArray()
        : [],
    [user?.id],
  );

  const sessions = useLiveQuery(
    async () =>
      user
        ? db.study_sessions.where('user_id').equals(user.id).and((s) => !s.deleted_at).toArray()
        : [],
    [user?.id],
  );

  const sortedSessions = useMemo(
    () => [...(sessions ?? [])].sort((a, b) => (a.started_at < b.started_at ? 1 : -1)),
    [sessions],
  );

  const chapterSuggestions = useMemo(
    () => (chapters ?? []).filter((c) => c.subject === timer.subject).map((c) => c.name),
    [chapters, timer.subject],
  );

  const displaySeconds = remainingSeconds !== null ? remainingSeconds : elapsedSeconds;
  const hasElapsed = elapsedSeconds > 0 || timer.isRunning;

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || manualMinutes <= 0) return;
    const ended = new Date();
    const started = new Date(ended.getTime() - manualMinutes * 60_000);
    const id = crypto.randomUUID();
    const row: StudySession = {
      id,
      user_id: user.id,
      subject: manualSubject,
      chapter_id: null,
      chapter_name: manualChapter.trim(),
      study_type: manualType,
      mode: 'manual',
      started_at: started.toISOString(),
      ended_at: ended.toISOString(),
      duration_seconds: Math.round(manualMinutes * 60),
      notes: manualNotes.trim(),
      is_manual: true,
      client_op_id: crypto.randomUUID(),
      version: 1,
      updated_at: ended.toISOString(),
      deleted_at: null,
    };
    await mutateLocalAndEnqueue(user.id, 'study_sessions', id, 'upsert', row as unknown as Record<string, unknown>);
    setManualChapter('');
    setManualNotes('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editingSession) return;
    await mutateLocalAndEnqueue(
      user.id,
      'study_sessions',
      editingSession.id,
      'upsert',
      editingSession as unknown as Record<string, unknown>,
    );
    setEditingSession(null);
  };

  const handleDelete = async (s: StudySession) => {
    if (!user) return;
    await mutateLocalAndEnqueue(user.id, 'study_sessions', s.id, 'delete', s as unknown as Record<string, unknown>);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Study Sessions &amp; Focus Timer</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Timestamp-backed timer persists across routes, reloads, tab sleep, and offline mode. Break time is tracked separately and excluded from study totals.
        </p>
      </div>

      {/* Unusually Long Inactivity Detection Banner */}
      {inactivityGapMinutes !== null && (
        <Card className="border-amber-500/40 bg-amber-500/10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <div>
                <p className="font-semibold">Detected ~{inactivityGapMinutes} minutes of timer inactivity</p>
                <p className="mt-0.5 text-amber-200/85">
                  Should these elapsed minutes count as Study (e.g. offline desk reading) or be excluded into Break records?
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void resolveInactivityGap(true)}
                className="rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Keep as Study
              </button>
              <button
                type="button"
                onClick={() => void resolveInactivityGap(false)}
                className="rounded-xl border border-amber-400/40 bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-amber-200"
              >
                Exclude as Break
              </button>
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Timer Card */}
        <Card className="lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-1">
              {MODES.map((m) => {
                const active =
                  m.id === 'stopwatch'
                    ? timer.mode === 'stopwatch'
                    : timer.mode === m.id && timer.targetMinutes === m.minutes;
                return (
                  <button
                    key={m.label}
                    type="button"
                    disabled={timer.isRunning}
                    onClick={() =>
                      void updateMeta({
                        mode: m.id,
                        targetMinutes: m.minutes || 50,
                      })
                    }
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                      active ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="number"
                min={5}
                max={240}
                disabled={timer.isRunning}
                value={customMinutes}
                onChange={(e) => setCustomMinutes(Number(e.target.value))}
                aria-label="Custom minutes"
                className="w-20 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={timer.isRunning}
                onClick={() => void updateMeta({ mode: 'custom', targetMinutes: Math.max(5, customMinutes) })}
                className="rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium hover:border-[var(--border-strong)] disabled:opacity-50"
              >
                Set Custom
              </button>
            </div>
          </div>

          {/* Clock Display */}
          <div className="my-8 text-center">
            <div
              data-testid="focus-main-clock"
              className="font-mono-num text-6xl font-bold tracking-tight text-[var(--text-primary)] sm:text-7xl"
            >
              {formatDurationHms(displaySeconds)}
            </div>
            <div className="mt-2 text-sm text-[var(--text-secondary)]">
              {timer.isRunning
                ? `Studying ${timer.subject}${timer.chapterName ? ` · ${timer.chapterName}` : ''}`
                : hasElapsed
                  ? `Paused · ${formatDurationHms(elapsedSeconds)} elapsed`
                  : 'Ready to start your focus block'}
            </div>
          </div>

          {/* Playback Controls */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => (timer.isRunning ? void pause() : void start())}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-7 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-500/20 transition hover:bg-[var(--accent-hover)]"
            >
              {timer.isRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {timer.isRunning ? 'Pause' : hasElapsed ? 'Resume' : 'Start Focus'}
            </button>

            {hasElapsed && (
              <>
                <button
                  type="button"
                  onClick={() => void stopAndSave()}
                  className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-5 py-3 text-sm font-semibold text-[var(--text-primary)]"
                >
                  <Square className="h-3.5 w-3.5 fill-current text-[var(--bad)]" />
                  Stop &amp; Save
                </button>
                <button
                  type="button"
                  onClick={() => void reset()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-4 py-3 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <RotateCcw className="h-4 w-4" />
                  Reset
                </button>
              </>
            )}
          </div>

          {/* Subject / Chapter / Study Type */}
          <div className="mt-8 grid gap-4 border-t border-[var(--border-subtle)] pt-6 sm:grid-cols-3">
            <div>
              <label htmlFor="ft-sub" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Subject
              </label>
              <select
                id="ft-sub"
                value={timer.subject}
                onChange={(e) => void updateMeta({ subject: e.target.value })}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
              >
                {SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ft-type" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Study type
              </label>
              <select
                id="ft-type"
                value={timer.studyType}
                onChange={(e) => void updateMeta({ studyType: e.target.value as StudyType })}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
              >
                {STUDY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ft-chap" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Chapter / Topic
              </label>
              <input
                id="ft-chap"
                list="focus-chapter-list"
                value={timer.chapterName}
                onChange={(e) => void updateMeta({ chapterName: e.target.value })}
                placeholder="e.g. Rotational Motion"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
              />
              <datalist id="focus-chapter-list">
                {chapterSuggestions.map((ch) => (
                  <option key={ch} value={ch} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-[220px] flex-1">
              <label htmlFor="ft-notes" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Session notes
              </label>
              <input
                id="ft-notes"
                value={timer.notes}
                onChange={(e) => void updateMeta({ notes: e.target.value })}
                placeholder="What are you targeting in this block?"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <button
                type="button"
                onClick={() => void updateMeta({ distractions: (timer.distractions || 0) + 1 })}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                + Log Distraction ({timer.distractions || 0})
              </button>
              <button
                type="button"
                onClick={() => toggleSound(!soundEnabled)}
                aria-pressed={soundEnabled}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)]"
              >
                {soundEnabled ? <Bell className="h-3.5 w-3.5 text-[var(--accent-cyan)]" /> : <BellOff className="h-3.5 w-3.5" />}
                {soundEnabled ? 'Chime On' : 'Muted'}
              </button>
              {soundEnabled && (
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.1}
                  value={soundVolume}
                  onChange={(e) => setSoundVolume(Number(e.target.value))}
                  aria-label="Timer chime volume"
                  className="w-16"
                />
              )}
            </div>
          </div>
        </Card>

        {/* Manual Offline Study Entry */}
        <Card>
          <h2 className="text-base font-semibold">Log Manual Session</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Record offline coaching lectures or timed desk study after completion.
          </p>
          <form onSubmit={handleAddManual} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Subject</label>
              <select
                value={manualSubject}
                onChange={(e) => setManualSubject(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
              >
                {SUBJECTS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Activity type</label>
              <select
                value={manualType}
                onChange={(e) => setManualType(e.target.value as StudyType)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
              >
                {STUDY_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Chapter</label>
              <input
                value={manualChapter}
                onChange={(e) => setManualChapter(e.target.value)}
                placeholder="e.g. Electrochemistry"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Duration (minutes)</label>
              <input
                type="number"
                min={1}
                max={720}
                required
                value={manualMinutes}
                onChange={(e) => setManualMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Notes</label>
              <input
                value={manualNotes}
                onChange={(e) => setManualNotes(e.target.value)}
                placeholder="Optional note"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Add Manual Time
            </button>
          </form>

          {/* Separate Break Tracking (Excluded from study totals) */}
          <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <Coffee className="h-3.5 w-3.5 text-amber-300" />
                Log Break (Excluded from Study Hours)
              </span>
              <span className="font-mono-num text-[var(--text-muted)]">{breakLogs?.length ?? 0} logged</span>
            </div>
            <div className="mt-2 flex gap-2">
              <input
                type="number"
                min={3}
                max={120}
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(Number(e.target.value))}
                aria-label="Break minutes"
                className="w-20 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2.5 py-1.5 text-xs font-mono-num"
              />
              <button
                type="button"
                onClick={async () => {
                  await logBreakMinutes(breakMinutes, 'Rest / Break interval');
                  setBreakNotice(true);
                  setTimeout(() => setBreakNotice(false), 2000);
                }}
                className="flex-1 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium hover:border-[var(--border-strong)]"
              >
                {breakNotice ? 'Break Logged ✓' : 'Record Break'}
              </button>
            </div>
          </div>
        </Card>
      </div>

      {/* Session History */}
      <Card>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">Recent Study Sessions</h2>
          <span className="font-mono-num text-xs text-[var(--text-secondary)]">
            {sortedSessions.length} sessions recorded
          </span>
        </div>

        {sortedSessions.length === 0 ? (
          <EmptyState
            icon={<Clock className="h-5 w-5" />}
            title="No study sessions recorded yet"
            description="Start the focus timer above or log a manual study block."
          />
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {sortedSessions.slice(0, 25).map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[var(--text-primary)]">{s.chapter_name || s.subject}</span>
                    <Badge tone={s.is_manual ? 'neutral' : 'accent'}>{s.study_type}</Badge>
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {s.subject} · {new Date(s.started_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                    {s.notes ? ` · ${s.notes}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-sm font-semibold text-[var(--text-primary)]">
                    {formatHoursMinutes(s.duration_seconds)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingSession(s)}
                    aria-label="Edit session"
                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(s)}
                    aria-label="Delete session"
                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--bad)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Post-Session Review Modal */}
      {lastCompleted && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">Focus Session Complete</h3>
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5 text-xs">
              <div>
                <span className="text-[var(--text-muted)]">Subject / Chapter</span>
                <div className="font-semibold text-[var(--text-primary)]">
                  {lastCompleted.subject}
                  {lastCompleted.chapterName ? ` · ${lastCompleted.chapterName}` : ''}
                </div>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Net Focus Time</span>
                <div className="font-mono-num font-bold text-[var(--accent-cyan)]">
                  {formatHoursMinutes(lastCompleted.durationSeconds)}
                </div>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Mode / Type</span>
                <div className="font-semibold">{lastCompleted.studyType}</div>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Distractions Logged</span>
                <div className="font-mono-num font-semibold">{lastCompleted.distractions}</div>
              </div>
            </div>
            {lastCompleted.notes && (
              <p className="text-xs text-[var(--text-secondary)]">Notes: {lastCompleted.notes}</p>
            )}
            <div className="flex flex-wrap justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const summary = lastCompleted;
                  clearLastCompleted();
                  openMynoWithPrompt(
                    'mentor',
                    `I just finished ${Math.round(summary.durationSeconds / 60)} min of ${summary.studyType} in ${summary.subject}${
                      summary.chapterName ? ` (${summary.chapterName})` : ''
                    } with ${summary.distractions} distractions. Should I log a practice set or update chapter progress next?`,
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-electric)]/35 bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-cyan)]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Review with Myno AI
              </button>
              <button
                type="button"
                onClick={clearLastCompleted}
                className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Session Modal */}
      {editingSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-6 shadow-2xl"
          >
            <h3 className="text-lg font-bold">Edit Study Session</h3>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Chapter</label>
              <input
                value={editingSession.chapter_name}
                onChange={(e) => setEditingSession({ ...editingSession, chapter_name: e.target.value })}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Duration (minutes)</label>
              <input
                type="number"
                min={1}
                max={1440}
                value={Math.round(editingSession.duration_seconds / 60)}
                onChange={(e) =>
                  setEditingSession({ ...editingSession, duration_seconds: Math.max(60, Number(e.target.value) * 60) })
                }
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Notes</label>
              <input
                value={editingSession.notes}
                onChange={(e) => setEditingSession({ ...editingSession, notes: e.target.value })}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingSession(null)}
                className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button type="submit" className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white">
                Save changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
