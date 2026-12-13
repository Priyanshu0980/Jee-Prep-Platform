import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowUpRight, Info, Layers, Plus, Trash2 } from 'lucide-react';
import { Badge, Card, EmptyState, StatCard } from '../../components/ui/Card';
import { useAuth } from '../../hooks/useAuth';
import { db } from '../../lib/offline/db';
import { mutateLocalAndEnqueue } from '../../lib/offline/syncEngine';
import { computeBacklogPriority } from '../../lib/analytics/calculations';
import type { BacklogItem, BacklogKind, PriorityLevel, StudyTask, Subject } from '../../types/domain';

const KINDS: BacklogKind[] = ['Chapter', 'Topic', 'Lecture', 'DPP', 'Practice', 'Revision', 'Test Analysis'];
const SUBJECTS: Array<Subject | 'General'> = ['Physics', 'Chemistry', 'Mathematics', 'General'];

export function BacklogPage() {
  const { user } = useAuth();
  const today = new Date().toISOString().slice(0, 10);

  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<BacklogKind>('DPP');
  const [subject, setSubject] = useState<Subject | 'General'>('Physics');
  const [chapterName, setChapterName] = useState('');
  const [estMin, setEstMin] = useState(60);
  const [targetDate, setTargetDate] = useState('');
  const [manualPriority, setManualPriority] = useState<'' | PriorityLevel>('');
  const [notes, setNotes] = useState('');
  const [showDone, setShowDone] = useState(false);

  const items = useLiveQuery(
    async () =>
      user
        ? db.backlog_items.where('user_id').equals(user.id).and((b) => !b.deleted_at).toArray()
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
  const practiceLogs = useLiveQuery(
    async () =>
      user
        ? db.practice_logs.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray()
        : [],
    [user?.id],
  );

  const enriched = useMemo(() => {
    const chList = chapters ?? [];
    const progMap = new Map((progressRows ?? []).map((p) => [p.chapter_id, p]));
    const prac = practiceLogs ?? [];

    return (items ?? [])
      .map((item) => {
        const ch = chList.find(
          (c) => c.subject === item.subject && c.name.toLowerCase() === item.chapter_name.toLowerCase(),
        );
        const prog = ch ? progMap.get(ch.id) : undefined;
        const chPrac = prac.filter(
          (l) => l.subject === item.subject && l.chapter_name.toLowerCase() === item.chapter_name.toLowerCase(),
        );
        const att = chPrac.reduce((a, l) => a + l.attempted, 0);
        const cor = chPrac.reduce((a, l) => a + l.correct, 0);
        const acc = att > 0 ? Math.round((cor / att) * 100) : null;
        const computed = computeBacklogPriority(item, ch, prog, acc, today);
        const effectiveRank =
          item.manual_priority === 'H'
            ? 110
            : item.manual_priority === 'M'
              ? 65
              : item.manual_priority === 'L'
                ? 25
                : computed.score;
        return { item, computed, effectiveRank };
      })
      .sort((a, b) => {
        if ((a.item.status === 'completed') !== (b.item.status === 'completed')) {
          return a.item.status === 'completed' ? 1 : -1;
        }
        return b.effectiveRank - a.effectiveRank;
      });
  }, [chapters, items, practiceLogs, progressRows, today]);

  const openItems = enriched.filter((e) => e.item.status !== 'completed');
  const completedItems = enriched.filter((e) => e.item.status === 'completed');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;

    const ch = (chapters ?? []).find(
      (c) => c.subject === subject && c.name.toLowerCase() === chapterName.trim().toLowerCase(),
    );
    const prog = ch ? (progressRows ?? []).find((p) => p.chapter_id === ch.id) : undefined;
    const calc = computeBacklogPriority(
      {
        subject,
        chapter_name: chapterName.trim(),
        estimated_minutes: estMin,
        target_date: targetDate || null,
        kind,
      },
      ch,
      prog,
      null,
      today,
    );

    const id = crypto.randomUUID();
    const row: BacklogItem = {
      id,
      user_id: user.id,
      title: title.trim(),
      kind,
      subject,
      chapter_name: chapterName.trim(),
      estimated_minutes: Math.max(10, estMin),
      target_date: targetDate || null,
      manual_priority: manualPriority || null,
      computed_priority_score: calc.score,
      priority_factors: calc.factors,
      status: 'open',
      notes: notes.trim(),
      version: 1,
      updated_at: new Date().toISOString(),
      deleted_at: null,
    };
    await mutateLocalAndEnqueue(user.id, 'backlog_items', id, 'upsert', row as unknown as Record<string, unknown>);
    setTitle('');
    setChapterName('');
    setNotes('');
  };

  const handleSendToToday = async (b: BacklogItem) => {
    if (!user) return;
    const id = crypto.randomUUID();
    const task: StudyTask = {
      id,
      user_id: user.id,
      title: `[Backlog] ${b.title}`,
      subject: b.subject === 'General' ? '' : b.subject,
      chapter_name: b.chapter_name,
      priority: b.manual_priority || (b.computed_priority_score >= 70 ? 'H' : 'M'),
      status: 'pending',
      due_date: today,
      scheduled_start: null,
      estimated_minutes: b.estimated_minutes,
      actual_minutes: null,
      is_recurring: false,
      recurrence_rule: null,
      last_completed_date: null,
      notes: b.notes,
      sort_order: 0,
      source: 'backlog',
      version: 1,
      updated_at: new Date().toISOString(),
      deleted_at: null,
    };
    await mutateLocalAndEnqueue(user.id, 'tasks', id, 'upsert', task as unknown as Record<string, unknown>);
    await mutateLocalAndEnqueue(user.id, 'backlog_items', b.id, 'upsert', {
      ...b,
      status: 'in_progress',
    });
  };

  const totalOpenHours = Math.round((openItems.reduce((a, e) => a + e.item.estimated_minutes, 0) / 60) * 10) / 10;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Backlog Manager</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Explainable deterministic priority scoring based on JEE weightage, prerequisite impact, overdue days,
          confidence, and practice accuracy. Override manually anytime.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Open Backlog" value={openItems.length} tone={openItems.length ? 'warn' : 'ok'} />
        <StatCard label="Estimated Effort" value={`${totalOpenHours}h`} subtext="To clear open backlog" />
        <StatCard label="Cleared Items" value={completedItems.length} tone="ok" />
      </div>

      <Card>
        <h2 className="mb-3 text-base font-semibold">Add Backlog Item</h2>
        <form onSubmit={handleAdd} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-4">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Rotational Motion DPP 4 + 5"
              className="sm:col-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <select
              aria-label="Backlog type"
              value={kind}
              onChange={(e) => setKind(e.target.value as BacklogKind)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            >
              {KINDS.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <select
              aria-label="Subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value as Subject | 'General')}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            >
              {SUBJECTS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <input
              value={chapterName}
              onChange={(e) => setChapterName(e.target.value)}
              placeholder="Chapter (for priority matching)"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={10}
              max={600}
              value={estMin}
              onChange={(e) => setEstMin(Number(e.target.value))}
              placeholder="Est. minutes"
              aria-label="Estimated minutes"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              aria-label="Target completion date"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <select
              aria-label="Manual priority override"
              value={manualPriority}
              onChange={(e) => setManualPriority(e.target.value as '' | PriorityLevel)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            >
              <option value="">Auto Priority (Explainable)</option>
              <option value="H">Override: High</option>
              <option value="M">Override: Medium</option>
              <option value="L">Override: Low</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes"
              className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Add Backlog
            </button>
          </div>
        </form>
      </Card>

      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">Prioritized Queue ({openItems.length} open)</h2>
        <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={showDone}
            onChange={(e) => setShowDone(e.target.checked)}
            className="accent-[var(--accent)]"
          />
          Show completed ({completedItems.length})
        </label>
      </div>

      {(showDone ? enriched : openItems).length === 0 ? (
        <EmptyState
          icon={<Layers className="h-5 w-5" />}
          title="Backlog queue is clear"
          description="Any skipped lectures, DPPs, or pending test analyses you log will appear here ranked by impact."
        />
      ) : (
        <div className="space-y-3">
          {(showDone ? enriched : openItems).map(({ item, computed }) => (
            <Card key={item.id} padding="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`font-semibold ${item.status === 'completed' ? 'line-through opacity-60' : ''}`}>
                      {item.title}
                    </span>
                    <Badge tone="neutral">{item.kind}</Badge>
                    <Badge tone="accent">{item.subject}</Badge>
                    <Badge tone={computed.score >= 70 ? 'bad' : computed.score >= 50 ? 'warn' : 'ok'}>
                      Score {computed.score}/100
                    </Badge>
                    {item.manual_priority && <Badge tone="warn">Manual: {item.manual_priority}</Badge>}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                    <Info className="h-3.5 w-3.5 shrink-0 text-[var(--accent-cyan)]" />
                    <span>{computed.factors.explanation}</span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Est: {item.estimated_minutes}m
                    {item.target_date ? ` · Target: ${item.target_date}` : ''}
                    {item.chapter_name ? ` · Chapter: ${item.chapter_name}` : ''}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Backlog status"
                    value={item.status}
                    onChange={(e) =>
                      user &&
                      void mutateLocalAndEnqueue(user.id, 'backlog_items', item.id, 'upsert', {
                        ...item,
                        status: e.target.value,
                      })
                    }
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2.5 py-1 text-xs"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In progress</option>
                    <option value="completed">Completed</option>
                  </select>

                  {item.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => void handleSendToToday(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium hover:border-[var(--border-strong)]"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      Schedule Today
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label="Delete backlog item"
                    onClick={() =>
                      user &&
                      void mutateLocalAndEnqueue(
                        user.id,
                        'backlog_items',
                        item.id,
                        'delete',
                        item as unknown as Record<string, unknown>,
                      )
                    }
                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--bad)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
