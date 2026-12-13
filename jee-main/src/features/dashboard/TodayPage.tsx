import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Circle,
  Clock,
  Coffee,
  Flag,
  Play,
  Plus,
  Save,
  Sparkles,
} from 'lucide-react';
import { Badge, Card, ProgressBar } from '../../components/ui/Card';
import { useAuth } from '../../hooks/useAuth';
import { useFocusTimer } from '../../hooks/useFocusTimer';
import { useAppStore } from '../../stores/useAppStore';
import { db } from '../../lib/offline/db';
import { mutateLocalAndEnqueue } from '../../lib/offline/syncEngine';
import { computeChapterMastery, formatDurationHms, formatHoursMinutes, toLocalDateKey } from '../../lib/analytics/calculations';
import type { DailyNote, PriorityLevel, StudyTask } from '../../types/domain';

export function TodayPage() {
  const { user, profile } = useAuth();
  const tz = profile?.timezone || 'Asia/Kolkata';
  const todayKey = toLocalDateKey(new Date(), tz);
  const { timer, start, pause, elapsedSeconds } = useFocusTimer(user?.id);
  const { openMynoWithPrompt, setMynoContext } = useAppStore();

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskSub, setNewTaskSub] = useState('Physics');
  const [newTaskMin, setNewTaskMin] = useState(45);
  const [newTaskPriority, setNewTaskPriority] = useState<PriorityLevel>('H');
  const [noteDraft, setNoteDraft] = useState('');
  const [breakDay, setBreakDay] = useState(false);
  const [noteSavedToast, setNoteSavedToast] = useState(false);

  useEffect(() => {
    setMynoContext({ route: '/app/today', pageLabel: 'Today' });
  }, [setMynoContext]);

  const tasks = useLiveQuery(
    async () => (user ? db.tasks.where('user_id').equals(user.id).and((t) => !t.deleted_at).toArray() : []),
    [user?.id],
  );
  const sessions = useLiveQuery(
    async () => (user ? db.study_sessions.where('user_id').equals(user.id).and((s) => !s.deleted_at).toArray() : []),
    [user?.id],
  );
  const mistakes = useLiveQuery(
    async () => (user ? db.mistakes.where('user_id').equals(user.id).and((m) => !m.deleted_at).toArray() : []),
    [user?.id],
  );
  const chapters = useLiveQuery(
    async () => (user ? db.syllabus_chapters.where('user_id').equals(user.id).and((c) => !c.deleted_at).toArray() : []),
    [user?.id],
  );
  const progressRows = useLiveQuery(
    async () => (user ? db.chapter_progress.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray() : []),
    [user?.id],
  );
  const existingDailyNote = useLiveQuery(
    async () =>
      user
        ? db.daily_notes
            .where('user_id')
            .equals(user.id)
            .and((n) => !n.deleted_at && n.note_date === todayKey)
            .first()
        : undefined,
    [user?.id, todayKey],
  );

  useEffect(() => {
    if (existingDailyNote) {
      setNoteDraft(existingDailyNote.content);
      setBreakDay(existingDailyNote.is_break_day);
    }
  }, [existingDailyNote]);

  const todayStats = useMemo(() => {
    const todaySessions = (sessions ?? [])
      .filter((s) => toLocalDateKey(s.started_at, tz) === todayKey)
      .sort((a, b) => (a.started_at < b.started_at ? 1 : -1));
    const totalSec = todaySessions.reduce((acc, s) => acc + s.duration_seconds, 0);
    const goalHrs = profile?.daily_study_goal_hours ?? 10;
    const pct = Math.min(100, Math.round((totalSec / (goalHrs * 3600)) * 100));

    const todayTasks = (tasks ?? [])
      .filter((t) => !t.due_date || t.due_date <= todayKey)
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
        return { H: 0, M: 1, L: 2 }[a.priority] - { H: 0, M: 1, L: 2 }[b.priority];
      });

    const progMap = new Map((progressRows ?? []).map((p) => [p.chapter_id, p]));
    const dueRevisions = (chapters ?? []).filter((ch) => {
      const p = progMap.get(ch.id);
      return p && computeChapterMastery(p).derivedStatus === 'revision_due';
    });
    const dueMistakes = (mistakes ?? []).filter(
      (m) => m.status !== 'reattempted_ok' && (!m.next_review_date || m.next_review_date <= todayKey),
    );

    return { todaySessions, totalSec, goalHrs, pct, todayTasks, dueRevisions, dueMistakes };
  }, [chapters, mistakes, profile?.daily_study_goal_hours, progressRows, sessions, tasks, todayKey, tz]);

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newTaskTitle.trim()) return;
    const task: StudyTask = {
      id: crypto.randomUUID(),
      user_id: user.id,
      title: newTaskTitle.trim(),
      subject: newTaskSub,
      chapter_name: '',
      priority: newTaskPriority,
      status: 'pending',
      due_date: todayKey,
      scheduled_start: null,
      estimated_minutes: newTaskMin,
      actual_minutes: null,
      is_recurring: false,
      recurrence_rule: null,
      last_completed_date: null,
      notes: '',
      sort_order: Date.now(),
      source: 'today',
      version: 1,
      updated_at: new Date().toISOString(),
      deleted_at: null,
    };
    await mutateLocalAndEnqueue(user.id, 'tasks', task.id, 'upsert', task as unknown as Record<string, unknown>);
    setNewTaskTitle('');
  };

  const toggleTask = async (task: StudyTask) => {
    if (!user) return;
    const nextStatus = task.status === 'done' ? 'pending' : 'done';
    await mutateLocalAndEnqueue(user.id, 'tasks', task.id, 'upsert', {
      ...task,
      status: nextStatus,
      last_completed_date: nextStatus === 'done' ? todayKey : task.last_completed_date,
    });
  };

  const handleSaveNote = async () => {
    if (!user) return;
    const id = existingDailyNote?.id || crypto.randomUUID();
    const record: DailyNote = {
      id,
      user_id: user.id,
      note_date: todayKey,
      content: noteDraft,
      goal_hours_override: existingDailyNote?.goal_hours_override ?? null,
      is_break_day: breakDay,
      version: existingDailyNote ? existingDailyNote.version + 1 : 1,
      updated_at: new Date().toISOString(),
      deleted_at: null,
    };
    await mutateLocalAndEnqueue(user.id, 'daily_notes', id, 'upsert', record as unknown as Record<string, unknown>);
    setNoteSavedToast(true);
    setTimeout(() => setNoteSavedToast(false), 2200);
  };

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">Today · Daily Execution</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {todayKey} · Target {todayStats.goalHrs}h ({tz})
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            openMynoWithPrompt(
              'planner',
              `Build a practical study plan for today (${todayKey}) prioritizing my ${todayStats.dueRevisions.length} due revisions and ${todayStats.dueMistakes.length} due mistakes.`,
            )
          }
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-electric)]/35 bg-[var(--accent-soft)] px-4 py-2 text-xs font-semibold text-[var(--accent-cyan)] hover:border-[var(--accent-electric)]"
        >
          <Sparkles className="h-4 w-4" />
          Ask myno AI for Today&apos;s Plan
        </button>
      </div>

      {/* Top Execution Strip */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Daily Focus Goal
            </span>
            <Clock className="h-4 w-4 text-[var(--accent-cyan)]" />
          </div>
          <div className="mt-2 font-mono-num text-3xl font-bold text-[var(--text-primary)]">
            {formatHoursMinutes(todayStats.totalSec)}
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {todayStats.pct}% of {todayStats.goalHrs}h daily target
          </p>
          <div className="mt-3">
            <ProgressBar value={todayStats.pct} color="var(--accent-electric)" label="Daily study progress" />
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-cyan)]">
                Persistent Focus Session
              </span>
              <div className="mt-1 font-display text-lg font-bold">
                {timer.subject}
                {timer.chapterName ? ` · ${timer.chapterName}` : ''}
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Mode: {timer.mode} · {timer.studyType} · Wall-clock persisted offline & across reloads
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono-num text-2xl font-bold text-[var(--accent-cyan)]">
                {formatDurationHms(elapsedSeconds)}
              </span>
              {timer.isRunning ? (
                <button
                  type="button"
                  onClick={() => void pause()}
                  className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-secondary)] px-4 py-2 text-xs font-semibold"
                >
                  Pause
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void start()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-electric)]"
                >
                  <Play className="h-3.5 w-3.5" />
                  {elapsedSeconds > 0 ? 'Resume' : 'Start Focus'}
                </button>
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* Main Split: Tasks + Due Items & Reflection */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Today Tasks */}
        <Card>
          <h2 className="font-display text-base font-bold">Today&apos;s Tasks &amp; Study Blocks</h2>

          <form onSubmit={handleAddTask} className="mt-3 flex flex-wrap gap-2">
            <input
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="Add focused task (e.g. Solve 35 Rotational PYQs)"
              className="min-w-[200px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-2 text-sm"
            />
            <select
              value={newTaskSub}
              onChange={(e) => setNewTaskSub(e.target.value)}
              aria-label="Subject"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2.5 py-2 text-xs"
            >
              <option value="Physics">Physics</option>
              <option value="Chemistry">Chemistry</option>
              <option value="Mathematics">Mathematics</option>
              <option value="General">General</option>
            </select>
            <select
              value={newTaskPriority}
              onChange={(e) => setNewTaskPriority(e.target.value as PriorityLevel)}
              aria-label="Priority"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2.5 py-2 text-xs"
            >
              <option value="H">High</option>
              <option value="M">Med</option>
              <option value="L">Low</option>
            </select>
            <input
              type="number"
              min={5}
              max={360}
              value={newTaskMin}
              onChange={(e) => setNewTaskMin(Number(e.target.value))}
              aria-label="Estimated minutes"
              className="w-16 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 py-2 text-xs font-mono-num"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-electric)]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>

          <div className="mt-4 space-y-2">
            {todayStats.todayTasks.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                No tasks scheduled for today yet. Add one above!
              </p>
            ) : (
              todayStats.todayTasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => void toggleTask(t)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2.5 text-left transition hover:border-[var(--border-strong)]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {t.status === 'done' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--ok)]" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    )}
                    <div className="min-w-0">
                      <div
                        className={`truncate text-sm font-medium ${
                          t.status === 'done' ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {t.title}
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {t.subject || 'General'} · {t.estimated_minutes}m
                      </div>
                    </div>
                  </div>
                  <Badge tone={t.priority === 'H' ? 'bad' : t.priority === 'M' ? 'warn' : 'neutral'}>
                    {t.priority}
                  </Badge>
                </button>
              ))
            )}
          </div>
        </Card>

        {/* Right Column: Revisions Due + Daily Reflection + Today's Logged Sessions */}
        <div className="space-y-5">
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold">Revisions &amp; Spaced Reattempts Due</h2>
              <Flag className="h-4 w-4 text-amber-300" />
            </div>
            {todayStats.dueMistakes.length === 0 && todayStats.dueRevisions.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--text-secondary)]">
                All spaced revisions and mistake reattempts are up to date today.
              </p>
            ) : (
              <ul className="mt-3 space-y-2 text-xs">
                {todayStats.dueMistakes.slice(0, 4).map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2"
                  >
                    <span>
                      <strong>{m.chapter_name}</strong> ({m.subject} · {m.category})
                    </span>
                    <Badge tone="warn">Mistake</Badge>
                  </li>
                ))}
                {todayStats.dueRevisions.slice(0, 3).map((ch) => (
                  <li
                    key={ch.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2"
                  >
                    <span>
                      <strong>{ch.name}</strong> ({ch.subject})
                    </span>
                    <Badge tone="accent">Rev Due</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold">Daily Note &amp; Recovery Mode</h2>
              <button
                type="button"
                onClick={() => setBreakDay((b) => !b)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                  breakDay
                    ? 'border-amber-400/40 bg-amber-400/15 text-amber-300'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                <Coffee className="h-3.5 w-3.5" />
                {breakDay ? 'Rest / Light Day On' : 'Mark Light Day'}
              </button>
            </div>
            <textarea
              rows={3}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Write a quick end-of-day note: what clicked, formula gaps, or tomorrow's opening priority..."
              className="mt-3 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3 text-sm"
            />
            <div className="mt-2.5 flex items-center justify-between">
              <span className="text-xs text-emerald-400">{noteSavedToast ? 'Saved to IndexedDB & sync queue' : ''}</span>
              <button
                type="button"
                onClick={() => void handleSaveNote()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-electric)]"
              >
                <Save className="h-3.5 w-3.5" />
                Save Note
              </button>
            </div>
          </Card>

          <Card>
            <h2 className="font-display text-base font-bold">Today&apos;s Focus Sessions ({todayStats.todaySessions.length})</h2>
            {todayStats.todaySessions.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--text-muted)]">No completed focus sessions yet today.</p>
            ) : (
              <ul className="mt-3 space-y-2 text-xs">
                {todayStats.todaySessions.slice(0, 6).map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2"
                  >
                    <span>
                      <strong>{s.subject}</strong>
                      {s.chapter_name ? ` · ${s.chapter_name}` : ''} ({s.study_type})
                    </span>
                    <span className="font-mono-num font-semibold text-[var(--accent-cyan)]">
                      {formatHoursMinutes(s.duration_seconds)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </motion.div>
  );
}
