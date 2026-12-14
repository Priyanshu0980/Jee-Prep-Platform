import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Calendar as CalIcon, CheckCircle2, GripVertical, List, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Badge, Card, EmptyState } from '../../components/ui/Card';
import { useAuth } from '../../hooks/useAuth';
import { db } from '../../lib/offline/db';
import { mutateLocalAndEnqueue } from '../../lib/offline/syncEngine';
import { taskSchema } from '../../lib/validation/schemas';
import { computeChapterMastery } from '../../lib/analytics/calculations';
import type { PriorityLevel, StudyTask } from '../../types/domain';

interface SuggestedTaskDraft {
  id: string;
  selected: boolean;
  title: string;
  subject: string;
  chapter_name: string;
  priority: PriorityLevel;
  estimated_minutes: number;
  reason: string;
}

export function PlannerPage() {
  const { user, profile } = useAuth();
  const today = new Date().toISOString().slice(0, 10);

  const [viewMode, setViewMode] = useState<'list' | 'weekly' | 'month'>('weekly');
  const [dateFilter, setDateFilter] = useState<'today' | 'week' | 'all'>('week');
  const [rescheduleDrafts, setRescheduleDrafts] = useState<Array<{ task: StudyTask; suggestedDate: string; selected: boolean }> | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [chapterName, setChapterName] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('M');
  const [dueDate, setDueDate] = useState(today);
  const [scheduledStart, setScheduledStart] = useState('');
  const [estimatedMin, setEstimatedMin] = useState(45);
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceRule, setRecurrenceRule] = useState<'daily' | 'weekdays' | 'weekly'>('daily');
  const [dragId, setDragId] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestedTaskDraft[] | null>(null);

  const tasks = useLiveQuery(
    async () =>
      user
        ? db.tasks.where('user_id').equals(user.id).and((t) => !t.deleted_at).toArray()
        : [],
    [user?.id],
  );
  const backlogs = useLiveQuery(
    async () =>
      user
        ? db.backlog_items.where('user_id').equals(user.id).and((b) => !b.deleted_at && b.status !== 'completed').toArray()
        : [],
    [user?.id],
  );
  const mistakes = useLiveQuery(
    async () =>
      user
        ? db.mistakes.where('user_id').equals(user.id).and((m) => !m.deleted_at && m.status !== 'reattempted_ok').toArray()
        : [],
    [user?.id],
  );
  const tests = useLiveQuery(
    async () =>
      user
        ? db.tests.where('user_id').equals(user.id).and((t) => !t.deleted_at && t.test_date >= today).toArray()
        : [],
    [user?.id],
  );
  const chapters = useLiveQuery(
    async () =>
      user
        ? db.syllabus_chapters.where('user_id').equals(user.id).and((c) => !c.deleted_at).toArray()
        : [],
    [user?.id],
  );
  const progressRows = useLiveQuery(
    async () =>
      user
        ? db.chapter_progress.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray()
        : [],
    [user?.id],
  );

  const sortedTasks = useMemo(
    () =>
      [...(tasks ?? [])].sort((a, b) => {
        if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
        return a.sort_order - b.sort_order || (a.due_date || '9999').localeCompare(b.due_date || '9999');
      }),
    [tasks],
  );

  const weekEnd = new Date(Date.now() + 6 * 86400_000).toISOString().slice(0, 10);
  const visibleTasks = useMemo(() => {
    return sortedTasks.filter((t) => {
      if (dateFilter === 'today') return !t.due_date || t.due_date <= today || t.is_recurring;
      if (dateFilter === 'week') return !t.due_date || (t.due_date >= today && t.due_date <= weekEnd) || t.is_recurring;
      return true;
    });
  }, [dateFilter, sortedTasks, today, weekEnd]);

  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }).map((_, i) => {
        const d = new Date(Date.now() + i * 86400_000);
        return {
          iso: d.toISOString().slice(0, 10),
          label: d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }),
        };
      }),
    [],
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const parsed = taskSchema.safeParse({
      title,
      subject,
      chapter_name: chapterName,
      priority,
      due_date: dueDate || null,
      scheduled_start: scheduledStart || null,
      estimated_minutes: estimatedMin,
      is_recurring: isRecurring,
      recurrence_rule: isRecurring ? recurrenceRule : null,
      notes: '',
    });
    if (!parsed.success) return;

    const id = crypto.randomUUID();
    const row: StudyTask = {
      id,
      user_id: user.id,
      ...parsed.data,
      status: 'pending',
      actual_minutes: null,
      last_completed_date: null,
      sort_order: sortedTasks.length + 1,
      source: 'manual',
      version: 1,
      updated_at: new Date().toISOString(),
      deleted_at: null,
    };
    await mutateLocalAndEnqueue(user.id, 'tasks', id, 'upsert', row as unknown as Record<string, unknown>);
    setTitle('');
    setChapterName('');
    setScheduledStart('');
  };

  const handleToggleDone = async (t: StudyTask) => {
    if (!user) return;
    const nextStatus = t.status === 'done' ? 'pending' : 'done';
    await mutateLocalAndEnqueue(user.id, 'tasks', t.id, 'upsert', {
      ...t,
      status: nextStatus,
      last_completed_date: nextStatus === 'done' ? today : t.last_completed_date,
    });
  };

  const handleDrop = async (targetId: string) => {
    if (!user || !dragId || dragId === targetId) return;
    const list = [...sortedTasks];
    const fromIdx = list.findIndex((t) => t.id === dragId);
    const toIdx = list.findIndex((t) => t.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    setDragId(null);

    for (let i = 0; i < list.length; i++) {
      if (list[i].sort_order !== i + 1) {
        await mutateLocalAndEnqueue(user.id, 'tasks', list[i].id, 'upsert', {
          ...list[i],
          sort_order: i + 1,
        });
      }
    }
  };

  /**
   * Deterministic planner suggestions: never mutates user tasks without explicit approval.
   */
  const generateSuggestions = () => {
    const drafts: SuggestedTaskDraft[] = [];
    const dueMistakes = (mistakes ?? []).filter((m) => !m.next_review_date || m.next_review_date <= today);
    if (dueMistakes.length > 0) {
      drafts.push({
        id: crypto.randomUUID(),
        selected: true,
        title: `Reattempt ${Math.min(5, dueMistakes.length)} due mistakes (${dueMistakes[0].chapter_name})`,
        subject: dueMistakes[0].subject,
        chapter_name: dueMistakes[0].chapter_name,
        priority: 'H',
        estimated_minutes: 30,
        reason: `${dueMistakes.length} spaced mistake review(s) due today`,
      });
    }

    const topBacklog = [...(backlogs ?? [])].sort((a, b) => b.computed_priority_score - a.computed_priority_score)[0];
    if (topBacklog) {
      drafts.push({
        id: crypto.randomUUID(),
        selected: true,
        title: `Clear backlog: ${topBacklog.title}`,
        subject: topBacklog.subject === 'General' ? '' : topBacklog.subject,
        chapter_name: topBacklog.chapter_name,
        priority: 'H',
        estimated_minutes: Math.min(90, topBacklog.estimated_minutes),
        reason: `Highest priority backlog item (${topBacklog.computed_priority_score}/100)`,
      });
    }

    const nextTest = [...(tests ?? [])].sort((a, b) => a.test_date.localeCompare(b.test_date))[0];
    if (nextTest) {
      drafts.push({
        id: crypto.randomUUID(),
        selected: true,
        title: `Revision block for ${nextTest.name}`,
        subject: '',
        chapter_name: '',
        priority: 'M',
        estimated_minutes: 60,
        reason: `Upcoming test on ${nextTest.test_date}`,
      });
    }

    // Find lowest mastery started chapter or revision_due chapter
    const progMap = new Map((progressRows ?? []).map((p) => [p.chapter_id, p]));
    const weakChapter = (chapters ?? [])
      .map((c) => {
        const p = progMap.get(c.id);
        return { c, score: p ? computeChapterMastery(p).score : 0 };
      })
      .find((x) => x.score > 0 && x.score < 60);

    if (weakChapter) {
      drafts.push({
        id: crypto.randomUUID(),
        selected: true,
        title: `Practice 25 PYQs: ${weakChapter.c.name}`,
        subject: weakChapter.c.subject,
        chapter_name: weakChapter.c.name,
        priority: 'M',
        estimated_minutes: 60,
        reason: `Chapter mastery currently ${weakChapter.score}%`,
      });
    }

    if (drafts.length === 0) {
      drafts.push({
        id: crypto.randomUUID(),
        selected: true,
        title: 'Mixed PYQ revision sprint (Physics + Chemistry + Maths)',
        subject: 'Physics',
        chapter_name: '',
        priority: 'M',
        estimated_minutes: 60,
        reason: `Balanced routine toward ${profile?.daily_study_goal_hours ?? 10}h daily goal`,
      });
    }

    setSuggestions(drafts);
  };

  const missedOverdueTasks = useMemo(
    () => (tasks ?? []).filter((t) => t.status === 'pending' && t.due_date && t.due_date < today),
    [tasks, today],
  );

  const openMissedTaskRescheduler = () => {
    const tomorrow = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);
    const dayAfter = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);
    setRescheduleDrafts(
      missedOverdueTasks.map((t, idx) => ({
        task: t,
        suggestedDate: t.priority === 'H' ? today : idx % 2 === 0 ? tomorrow : dayAfter,
        selected: true,
      })),
    );
  };

  const applyReschedule = async () => {
    if (!user || !rescheduleDrafts) return;
    for (const d of rescheduleDrafts) {
      if (!d.selected) continue;
      await mutateLocalAndEnqueue(user.id, 'tasks', d.task.id, 'upsert', {
        ...d.task,
        due_date: d.suggestedDate,
        notes: `${d.task.notes ? `${d.task.notes} · ` : ''}Rescheduled cleanly on ${today}`,
      });
    }
    setRescheduleDrafts(null);
  };

  const applyApprovedSuggestions = async () => {
    if (!user || !suggestions) return;
    const chosen = suggestions.filter((s) => s.selected);
    for (let i = 0; i < chosen.length; i++) {
      const s = chosen[i];
      const id = crypto.randomUUID();
      const row: StudyTask = {
        id,
        user_id: user.id,
        title: s.title,
        subject: s.subject,
        chapter_name: s.chapter_name,
        priority: s.priority,
        status: 'pending',
        due_date: today,
        scheduled_start: null,
        estimated_minutes: s.estimated_minutes,
        actual_minutes: null,
        is_recurring: false,
        recurrence_rule: null,
        last_completed_date: null,
        notes: `Suggested: ${s.reason}`,
        sort_order: sortedTasks.length + i + 1,
        source: 'smart_suggestion',
        version: 1,
        updated_at: new Date().toISOString(),
        deleted_at: null,
      };
      await mutateLocalAndEnqueue(user.id, 'tasks', id, 'upsert', row as unknown as Record<string, unknown>);
    }
    setSuggestions(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Smart Study Planner</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Daily &amp; weekly time blocking with drag-and-drop ordering. Suggestions always require your approval.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1">
            <button
              type="button"
              onClick={() => {
                setViewMode('list');
                setDateFilter('today');
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-semibold ${
                viewMode === 'list' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Day
            </button>
            <button
              type="button"
              onClick={() => setViewMode('weekly')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-semibold ${
                viewMode === 'weekly' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              <CalIcon className="h-3.5 w-3.5" />
              Week
            </button>
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-semibold ${
                viewMode === 'month' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              <CalIcon className="h-3.5 w-3.5" />
              Month
            </button>
          </div>
          {missedOverdueTasks.length > 0 && (
            <button
              type="button"
              onClick={openMissedTaskRescheduler}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200"
            >
              Missed Tasks ({missedOverdueTasks.length})
            </button>
          )}
          <button
            type="button"
            onClick={generateSuggestions}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-500/30 bg-blue-500/15 px-3.5 py-2 text-xs font-semibold text-blue-300"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Propose Weekly Plan
          </button>
        </div>
      </div>

      {/* Add Task Form */}
      <Card>
        <form onSubmit={handleAdd} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-4">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Task title (e.g. Solve Electrostatics 30 PYQs)"
              className="sm:col-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <select
              aria-label="Subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            >
              <option value="">General</option>
              <option value="Physics">Physics</option>
              <option value="Chemistry">Chemistry</option>
              <option value="Mathematics">Mathematics</option>
            </select>
            <select
              aria-label="Priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as PriorityLevel)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            >
              <option value="H">High priority</option>
              <option value="M">Medium priority</option>
              <option value="L">Low priority</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              value={chapterName}
              onChange={(e) => setChapterName(e.target.value)}
              placeholder="Chapter (optional)"
              className="w-44 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <input
              type="date"
              aria-label="Due date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <input
              type="time"
              aria-label="Start time block"
              value={scheduledStart}
              onChange={(e) => setScheduledStart(e.target.value)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={5}
              max={480}
              aria-label="Estimated minutes"
              value={estimatedMin}
              onChange={(e) => setEstimatedMin(Number(e.target.value))}
              className="w-24 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Recurring
            </label>
            {isRecurring && (
              <select
                value={recurrenceRule}
                onChange={(e) => setRecurrenceRule(e.target.value as typeof recurrenceRule)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2.5 py-2 text-xs"
              >
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays</option>
                <option value="weekly">Weekly</option>
              </select>
            )}
            <button
              type="submit"
              className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Add Task
            </button>
          </div>
        </form>
      </Card>

      {viewMode === 'month' ? (
        <Card>
          <h2 className="mb-3 font-display text-base font-bold">30-Day Schedule Matrix</h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 lg:grid-cols-7">
            {Array.from({ length: 28 }).map((_, idx) => {
              const d = new Date(Date.now() + idx * 86400_000).toISOString().slice(0, 10);
              const dayTasks = sortedTasks.filter((t) => t.due_date === d);
              return (
                <div
                  key={d}
                  className={`min-h-[84px] rounded-xl border p-2 text-xs ${
                    d === today
                      ? 'border-[var(--accent-electric)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]'
                  }`}
                >
                  <div className="font-mono-num text-[10px] font-semibold text-[var(--text-muted)]">{d.slice(5)}</div>
                  <div className="mt-1 space-y-1">
                    {dayTasks.slice(0, 3).map((t) => (
                      <div key={t.id} className="truncate rounded bg-[var(--bg-card)] px-1.5 py-0.5 text-[10px]">
                        {t.title}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      ) : viewMode === 'weekly' ? (
        <div className="grid gap-3 md:grid-cols-7">
          {weekDays.map((day) => {
            const dayTasks = sortedTasks.filter((t) => t.due_date === day.iso || (t.is_recurring && t.recurrence_rule === 'daily'));
            return (
              <Card key={day.iso} padding="p-3">
                <div className="mb-2 border-b border-[var(--border-subtle)] pb-2 text-xs font-bold text-[var(--text-primary)]">
                  {day.label}
                </div>
                <div className="space-y-2">
                  {dayTasks.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-muted)]">No scheduled items</p>
                  ) : (
                    dayTasks.map((t) => (
                      <div
                        key={t.id}
                        className={`rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2 text-xs ${
                          t.status === 'done' ? 'opacity-50 line-through' : ''
                        }`}
                      >
                        <div className="font-medium">{t.title}</div>
                        <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                          {t.scheduled_start ? `${t.scheduled_start} · ` : ''}
                          {t.estimated_minutes}m
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <>
          <div className="flex gap-2">
            {(['today', 'week', 'all'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setDateFilter(f)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-medium capitalize ${
                  dateFilter === f
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                }`}
              >
                {f === 'week' ? 'Next 7 days' : f}
              </button>
            ))}
          </div>

          <Card>
            {visibleTasks.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5" />}
                title="No tasks in this filter"
                description="Add a task above or click 'Suggest Daily Plan' to review smart suggestions."
              />
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {visibleTasks.map((t) => (
                  <div
                    key={t.id}
                    draggable
                    onDragStart={() => setDragId(t.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => void handleDrop(t.id)}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-[var(--text-muted)]" />
                      <input
                        type="checkbox"
                        checked={t.status === 'done'}
                        onChange={() => void handleToggleDone(t)}
                        aria-label={`Mark ${t.title} done`}
                        className="h-4 w-4 accent-[var(--ok)]"
                      />
                      <div className="min-w-0">
                        <div className={`text-sm font-medium ${t.status === 'done' ? 'line-through opacity-60' : ''}`}>
                          {t.title}
                        </div>
                        <div className="text-xs text-[var(--text-secondary)]">
                          {[
                            t.subject || 'General',
                            t.chapter_name,
                            `${t.estimated_minutes}m`,
                            t.scheduled_start,
                            t.due_date,
                            t.is_recurring ? `Repeats ${t.recurrence_rule}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Badge tone={t.priority === 'H' ? 'bad' : t.priority === 'M' ? 'warn' : 'neutral'}>
                        {t.priority}
                      </Badge>
                      <button
                        type="button"
                        aria-label="Delete task"
                        onClick={() =>
                          user &&
                          void mutateLocalAndEnqueue(
                            user.id,
                            'tasks',
                            t.id,
                            'delete',
                            t as unknown as Record<string, unknown>,
                          )
                        }
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--bad)]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      {/* Approval-First Missed Task Rescheduler Modal */}
      {rescheduleDrafts && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg space-y-4 rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold">Intelligent Missed-Task Rescheduler</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Overdue tasks are never blindly rolled forward. Approve proposed new dates balanced by priority:
            </p>
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {rescheduleDrafts.map((item, idx) => (
                <div key={item.task.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-3 text-xs">
                  <label className="flex items-center gap-2.5 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onChange={(e) =>
                        setRescheduleDrafts((prev) =>
                          prev ? prev.map((x, i) => (i === idx ? { ...x, selected: e.target.checked } : x)) : null,
                        )
                      }
                    />
                    <span className="truncate font-medium">{item.task.title}</span>
                  </label>
                  <input
                    type="date"
                    value={item.suggestedDate}
                    onChange={(e) =>
                      setRescheduleDrafts((prev) =>
                        prev ? prev.map((x, i) => (i === idx ? { ...x, suggestedDate: e.target.value } : x)) : null,
                      )
                    }
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1 text-xs"
                  />
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRescheduleDrafts(null)}
                className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void applyReschedule()}
                className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white"
              >
                Approve &amp; Reschedule
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Approval-First Plan Suggestion Modal */}
      {suggestions && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg space-y-4 rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold">Review Suggested Plan for Today</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Nothing is added to your planner until you approve. Uncheck any suggestion you want to skip.
            </p>
            <div className="space-y-2.5">
              {suggestions.map((s) => (
                <label
                  key={s.id}
                  className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-3"
                >
                  <input
                    type="checkbox"
                    checked={s.selected}
                    onChange={(e) =>
                      setSuggestions((prev) =>
                        prev ? prev.map((x) => (x.id === s.id ? { ...x, selected: e.target.checked } : x)) : null,
                      )
                    }
                    className="mt-1 accent-[var(--accent)]"
                  />
                  <div className="min-w-0 flex-1 text-xs">
                    <div className="font-semibold text-[var(--text-primary)]">{s.title}</div>
                    <div className="mt-0.5 text-[var(--text-secondary)]">
                      {s.estimated_minutes}m · {s.reason}
                    </div>
                  </div>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSuggestions(null)}
                className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void applyApprovedSuggestions()}
                className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white"
              >
                Approve &amp; Add Selected
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
