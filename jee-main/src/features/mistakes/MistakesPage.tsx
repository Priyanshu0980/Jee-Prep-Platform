import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Flag, Layers, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Badge, Card, EmptyState } from '../../components/ui/Card';
import { useAuth } from '../../hooks/useAuth';
import { db } from '../../lib/offline/db';
import { mutateLocalAndEnqueue } from '../../lib/offline/syncEngine';
import { supabase } from '../../lib/supabase/client';
import { mistakeSchema } from '../../lib/validation/schemas';
import type { MistakeCategory, MistakeEntry, MistakeStatus, Subject } from '../../types/domain';

const SUBJECTS: Subject[] = ['Physics', 'Chemistry', 'Mathematics'];
const CATEGORIES: MistakeCategory[] = [
  'Conceptual',
  'Calculation',
  'Formula',
  'Misinterpretation',
  'Question-Reading',
  'Time-Management',
  'Memory/Revision',
  'Other',
];

const STATUS_BADGE: Record<MistakeStatus, { label: string; tone: 'warn' | 'accent' | 'ok' | 'bad' }> = {
  needs_review: { label: 'Needs review', tone: 'warn' },
  reviewed: { label: 'Reviewed', tone: 'accent' },
  reattempted_ok: { label: 'Reattempted OK', tone: 'ok' },
  reattempted_fail: { label: 'Reattempt failed', tone: 'bad' },
};

function nextSpacedDate(reviewCount: number, outcome: MistakeStatus): string {
  const days =
    outcome === 'reattempted_fail'
      ? 1
      : outcome === 'reattempted_ok'
        ? [3, 7, 14, 30][Math.min(3, reviewCount)]
        : 2;
  return new Date(Date.now() + days * 86400_000).toISOString().slice(0, 10);
}

export function MistakesPage() {
  const { user } = useAuth();
  const today = new Date().toISOString().slice(0, 10);

  const [subject, setSubject] = useState<Subject>('Physics');
  const [chapter, setChapter] = useState('');
  const [questionRef, setQuestionRef] = useState('');
  const [source, setSource] = useState('');
  const [category, setCategory] = useState<MistakeCategory>('Conceptual');
  const [explanation, setExplanation] = useState('');
  const [correctApproach, setCorrectApproach] = useState('');
  const [keyConcept, setKeyConcept] = useState('');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [filterStatus, setFilterStatus] = useState<'all' | 'due' | MistakeStatus>('all');
  const [filterSub, setFilterSub] = useState<'All' | Subject>('All');
  const [flashcardIndex, setFlashcardIndex] = useState<number | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mistakes = useLiveQuery(
    async () =>
      user
        ? db.mistakes.where('user_id').equals(user.id).and((m) => !m.deleted_at).toArray()
        : [],
    [user?.id],
  );

  const activeMistakes = useMemo(
    () => [...(mistakes ?? [])].sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1)),
    [mistakes],
  );

  const dueCount = useMemo(
    () => activeMistakes.filter((m) => m.status !== 'reattempted_ok' && (!m.next_review_date || m.next_review_date <= today)).length,
    [activeMistakes, today],
  );

  const recurringPatterns = useMemo(() => {
    const counts = new Map<string, { subject: Subject; chapter: string; category: MistakeCategory; count: number }>();
    for (const m of activeMistakes) {
      if (m.status === 'reattempted_ok') continue;
      const key = `${m.subject}|${m.chapter_name.toLowerCase()}|${m.category}`;
      const cur = counts.get(key) || { subject: m.subject, chapter: m.chapter_name, category: m.category, count: 0 };
      cur.count++;
      counts.set(key, cur);
    }
    return Array.from(counts.values())
      .filter((x) => x.count >= 2)
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
  }, [activeMistakes]);

  const filtered = useMemo(() => {
    return activeMistakes.filter((m) => {
      if (filterSub !== 'All' && m.subject !== filterSub) return false;
      if (filterStatus === 'due') {
        return m.status !== 'reattempted_ok' && (!m.next_review_date || m.next_review_date <= today);
      }
      if (filterStatus !== 'all' && m.status !== filterStatus) return false;
      return true;
    });
  }, [activeMistakes, filterStatus, filterSub, today]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);

    const parsed = mistakeSchema.safeParse({
      question_ref: questionRef,
      subject,
      chapter_name: chapter,
      source,
      category,
      mistake_explanation: explanation,
      correct_approach: correctApproach,
      key_concept: keyConcept,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Check mistake fields.');
      return;
    }

    let attachmentPath: string | null = null;
    if (attachmentFile) {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(attachmentFile.type) || attachmentFile.size > 5 * 1024 * 1024) {
        setError('Attachment must be PNG/JPG/WebP under 5 MB.');
        return;
      }
      if (supabase && navigator.onLine) {
        const path = `${user.id}/${crypto.randomUUID()}-${attachmentFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const { error: upErr } = await supabase.storage.from('mistake-attachments').upload(path, attachmentFile);
        if (!upErr) attachmentPath = path;
      }
    }

    const id = crypto.randomUUID();
    const row: MistakeEntry = {
      id,
      user_id: user.id,
      ...parsed.data,
      attachment_path: attachmentPath,
      status: 'needs_review',
      next_review_date: new Date(Date.now() + 86400_000).toISOString().slice(0, 10),
      review_count: 0,
      last_reviewed_at: null,
      version: 1,
      updated_at: new Date().toISOString(),
      deleted_at: null,
    };

    await mutateLocalAndEnqueue(user.id, 'mistakes', id, 'upsert', row as unknown as Record<string, unknown>);
    setQuestionRef('');
    setChapter('');
    setSource('');
    setExplanation('');
    setCorrectApproach('');
    setKeyConcept('');
    setAttachmentFile(null);
  };

  const handleUpdateStatus = async (m: MistakeEntry, status: MistakeStatus) => {
    if (!user) return;
    const nextCount = m.review_count + 1;
    const updated: MistakeEntry = {
      ...m,
      status,
      review_count: nextCount,
      last_reviewed_at: new Date().toISOString(),
      next_review_date: nextSpacedDate(nextCount, status),
    };
    await mutateLocalAndEnqueue(user.id, 'mistakes', m.id, 'upsert', updated as unknown as Record<string, unknown>);
    if (supabase && navigator.onLine && (status === 'reattempted_ok' || status === 'reattempted_fail' || status === 'reviewed')) {
      const outcome = status === 'reattempted_ok' ? 'success' : status === 'reattempted_fail' ? 'failed' : 'partial';
      try {
        await supabase
          .from('mistake_correction_history')
          .insert({
            user_id: user.id,
            mistake_id: m.id,
            outcome,
            notes: `Status marked ${status} (review #${nextCount})`,
          });
      } catch {
        // Optional audit history
      }
    }
  };

  const flashList = filtered.length ? filtered : activeMistakes;
  const activeCard = flashcardIndex !== null ? flashList[flashcardIndex] : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Mistake Notebook</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {dueCount} mistake(s) due for spaced reattempt today · {activeMistakes.length} total logged.
          </p>
        </div>
        <button
          type="button"
          disabled={flashList.length === 0}
          onClick={() => {
            setFlashcardIndex(0);
            setShowAnswer(false);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
        >
          <Layers className="h-4 w-4" />
          Flashcard Review ({flashList.length})
        </button>
      </div>

      {/* Recurring Weakness Detection Alert */}
      {recurringPatterns.length > 0 && (
        <Card className="border-amber-500/35 bg-amber-500/10">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
            Recurring Mistake Intelligence
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Mistakes are only marked resolved after a successful correction attempt. Repeated patterns detected in:
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {recurringPatterns.map((p) => (
              <span
                key={`${p.subject}-${p.chapter}-${p.category}`}
                className="rounded-xl border border-amber-400/35 bg-[var(--bg-card)] px-3 py-1 text-xs font-medium text-amber-200"
              >
                {p.subject} · {p.chapter} ({p.category}: {p.count}x)
              </span>
            ))}
          </div>
        </Card>
      )}

      {/* Add Mistake Form */}
      <Card>
        <h2 className="mb-3 text-base font-semibold">Log a Mistake</h2>
        {error && <div className="mb-3 rounded-xl bg-rose-500/10 p-2.5 text-xs text-rose-300">{error}</div>}
        <form onSubmit={handleAdd} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-4">
            <select
              aria-label="Subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value as Subject)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            >
              {SUBJECTS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <input
              required
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
              placeholder="Chapter *"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <select
              aria-label="Mistake category"
              value={category}
              onChange={(e) => setCategory(e.target.value as MistakeCategory)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            >
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <input
              value={questionRef}
              onChange={(e) => setQuestionRef(e.target.value)}
              placeholder="Q Ref (e.g. QFT-02 Q14)"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <textarea
              required
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="What went wrong? *"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={correctApproach}
              onChange={(e) => setCorrectApproach(e.target.value)}
              placeholder="Correct approach & solution steps"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <input
              value={keyConcept}
              onChange={(e) => setKeyConcept(e.target.value)}
              placeholder="Key formula or concept to remember"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <input
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="Source (Quizrr, PYQ 2024, Module)"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-label="Question image attachment"
              onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-1.5 text-xs"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Save Mistake
            </button>
          </div>
        </form>
      </Card>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {(['all', 'due', 'needs_review', 'reviewed', 'reattempted_ok', 'reattempted_fail'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilterStatus(st)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              filterStatus === st
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
            }`}
          >
            {st === 'all' ? 'All' : st === 'due' ? `Due Today (${dueCount})` : STATUS_BADGE[st].label}
          </button>
        ))}

        <select
          value={filterSub}
          onChange={(e) => setFilterSub(e.target.value as 'All' | Subject)}
          className="ml-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs"
        >
          <option value="All">All subjects</option>
          {SUBJECTS.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Mistake List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Flag className="h-5 w-5" />}
          title="No mistakes in this view"
          description="Log wrong questions from mock tests or DPPs to build your spaced-revision mistake notebook."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((m) => {
            const b = STATUS_BADGE[m.status];
            return (
              <Card key={m.id} padding="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold">{m.chapter_name}</span>
                      <Badge tone="neutral">{m.subject}</Badge>
                      <Badge tone="bad">{m.category}</Badge>
                      <Badge tone={b.tone}>{b.label}</Badge>
                      {m.question_ref && <span className="text-xs text-[var(--text-muted)]">{m.question_ref}</span>}
                    </div>
                    <p className="text-sm text-[var(--text-primary)]">{m.mistake_explanation}</p>
                    {m.correct_approach && (
                      <p className="text-xs text-emerald-400">Correct approach: {m.correct_approach}</p>
                    )}
                    {m.key_concept && (
                      <p className="text-xs text-cyan-400">Formula / Key concept: {m.key_concept}</p>
                    )}
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Next reattempt: {m.next_review_date || 'unscheduled'} · Reviewed {m.review_count}x
                      {m.source ? ` · ${m.source}` : ''}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <select
                      aria-label="Update mistake status"
                      value={m.status}
                      onChange={(e) => void handleUpdateStatus(m, e.target.value as MistakeStatus)}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2.5 py-1 text-xs"
                    >
                      <option value="needs_review">Needs review</option>
                      <option value="reviewed">Reviewed</option>
                      <option value="reattempted_ok">Reattempted OK</option>
                      <option value="reattempted_fail">Reattempt failed</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        user &&
                        void mutateLocalAndEnqueue(
                          user.id,
                          'mistakes',
                          m.id,
                          'delete',
                          m as unknown as Record<string, unknown>,
                        )
                      }
                      aria-label="Delete mistake"
                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--bad)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Flashcard Review Modal */}
      {activeCard && flashcardIndex !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg space-y-4 rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                Flashcard {flashcardIndex + 1} / {flashList.length}
              </span>
              <button
                type="button"
                onClick={() => setFlashcardIndex(null)}
                className="text-xs text-[var(--accent)]"
              >
                Close
              </button>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-5">
              <div className="text-xs font-semibold text-[var(--accent-cyan)]">
                {activeCard.subject} · {activeCard.chapter_name} · {activeCard.category}
              </div>
              <p className="mt-3 text-base font-medium">{activeCard.mistake_explanation}</p>
              {showAnswer && (
                <div className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-3 text-sm">
                  {activeCard.correct_approach && (
                    <p className="text-emerald-400">
                      <strong>Correct Approach:</strong> {activeCard.correct_approach}
                    </p>
                  )}
                  {activeCard.key_concept && (
                    <p className="text-cyan-400">
                      <strong>Concept:</strong> {activeCard.key_concept}
                    </p>
                  )}
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowAnswer((s) => !s)}
                className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold"
              >
                {showAnswer ? 'Hide Approach' : 'Reveal Approach'}
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await handleUpdateStatus(activeCard, 'reattempted_fail');
                    setShowAnswer(false);
                    setFlashcardIndex((i) => (i !== null && i + 1 < flashList.length ? i + 1 : null));
                  }}
                  className="rounded-xl bg-rose-500/20 px-3.5 py-2 text-xs font-semibold text-rose-300"
                >
                  Reattempt Failed
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await handleUpdateStatus(activeCard, 'reattempted_ok');
                    setShowAnswer(false);
                    setFlashcardIndex((i) => (i !== null && i + 1 < flashList.length ? i + 1 : null));
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/20 px-3.5 py-2 text-xs font-semibold text-emerald-300"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Solved Cleanly
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
