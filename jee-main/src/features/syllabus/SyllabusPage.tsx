import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, ChevronDown, Info, Plus, Search, SlidersHorizontal, Trash2, Upload } from 'lucide-react';
import { Badge, Card, EmptyState, ProgressBar } from '../../components/ui/Card';
import { useAuth } from '../../hooks/useAuth';
import { db } from '../../lib/offline/db';
import { mutateLocalAndEnqueue } from '../../lib/offline/syncEngine';
import {
  computeChapterMastery,
  computeFivePillarMastery,
  DEFAULT_MASTERY_WEIGHTS,
  type MasteryWeights,
} from '../../lib/analytics/calculations';
import { SYLLABUS_NOTICE, SYLLABUS_VERSION } from '../../data/jeeSyllabusCatalog';
import { trackProductEvent } from '../../services/analyticsTracker';
import { useAppStore } from '../../stores/useAppStore';
import type { ChapterProgress, ChapterStatus, ChemistryDivision, Subject, SyllabusChapter } from '../../types/domain';

const SUBJECTS: Subject[] = ['Physics', 'Chemistry', 'Mathematics'];
const SUB_COLORS: Record<Subject, string> = {
  Physics: 'var(--phys)',
  Chemistry: 'var(--chem)',
  Mathematics: 'var(--math)',
};

const STATUS_LABELS: Record<ChapterStatus, { label: string; tone: 'neutral' | 'accent' | 'ok' | 'warn' | 'bad' }> = {
  not_started: { label: 'Not started', tone: 'neutral' },
  in_progress: { label: 'In progress', tone: 'accent' },
  theory_completed: { label: 'Theory done', tone: 'accent' },
  practice_in_progress: { label: 'Practice active', tone: 'warn' },
  revision_due: { label: 'Revision due', tone: 'warn' },
  completed: { label: 'Completed', tone: 'ok' },
  needs_improvement: { label: 'Needs improvement', tone: 'bad' },
};

const PROGRESS_CHECKBOXES: Array<{ key: keyof ChapterProgress; short: string; label: string }> = [
  { key: 'theory_done', short: 'TH', label: 'Theory' },
  { key: 'lectures_done', short: 'LEC', label: 'Lectures' },
  { key: 'notes_done', short: 'NT', label: 'Notes' },
  { key: 'examples_done', short: 'EX', label: 'Examples' },
  { key: 'practice_done', short: 'PR', label: 'Practice' },
  { key: 'dpp_done', short: 'DPP', label: 'DPP' },
  { key: 'pyq_done', short: 'PYQ', label: 'PYQ' },
  { key: 'main_practice_done', short: 'MN', label: 'Main Practice' },
  { key: 'adv_practice_done', short: 'ADV', label: 'Adv Practice' },
  { key: 'rev1_done', short: 'R1', label: 'Revision 1' },
  { key: 'rev2_done', short: 'R2', label: 'Revision 2' },
  { key: 'rev3_done', short: 'R3', label: 'Revision 3' },
];

export function SyllabusPage() {
  const { user, seedInitialSyllabusIfEmpty } = useAuth();
  const [searchParams] = useSearchParams();

  const [subjectFilter, setSubjectFilter] = useState<'All' | Subject>('All');
  const [chemDivisionFilter, setChemDivisionFilter] = useState<'All' | Exclude<ChemistryDivision, 'General'>>('All');
  const [examFilter, setExamFilter] = useState<'all' | 'main' | 'advanced'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ChapterStatus | 'weak'>('all');
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [weights, setWeights] = useState<MasteryWeights>(DEFAULT_MASTERY_WEIGHTS);
  const [showFormula, setShowFormula] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const { setMynoContext } = useAppStore();

  const [newSubject, setNewSubject] = useState<Subject>('Physics');
  const [newName, setNewName] = useState('');
  const [newUnit, setNewUnit] = useState('');
  const [newTopics, setNewTopics] = useState('');

  const chapters = useLiveQuery(
    async () =>
      user
        ? db.syllabus_chapters.where('user_id').equals(user.id).and((c) => !c.deleted_at).toArray()
        : [],
    [user?.id],
  );
  const progressHistoryRows = useLiveQuery(
    async () =>
      user
        ? db.chapter_progress_history.where('user_id').equals(user.id).reverse().sortBy('created_at')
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
  const progressMap = useMemo(
    () => new Map((progressRows ?? []).map((p) => [p.chapter_id, p])),
    [progressRows],
  );

  const buildDefaultProgress = (chapterId: string): ChapterProgress => ({
    id: crypto.randomUUID(),
    user_id: user!.id,
    chapter_id: chapterId,
    theory_done: false,
    lectures_done: false,
    notes_done: false,
    examples_done: false,
    practice_done: false,
    dpp_done: false,
    pyq_done: false,
    main_practice_done: false,
    adv_practice_done: false,
    rev1_done: false,
    rev2_done: false,
    rev3_done: false,
    chapter_tests_done: 0,
    chapter_tests_total: 4,
    accuracy_pct: null,
    confidence: 3,
    weakness_level: 'none',
    priority: 'medium',
    status: 'not_started',
    topic_progress: {},
    last_studied_at: null,
    mastery_score: 0,
    version: 1,
    updated_at: new Date().toISOString(),
    deleted_at: null,
  });

  const saveProgress = async (
    chapterId: string,
    patch: Partial<ChapterProgress>,
    reason = 'Manual syllabus update',
  ) => {
    if (!user) return;
    const base = progressMap.get(chapterId) ?? buildDefaultProgress(chapterId);
    const prevScore = base.mastery_score ?? 0;
    const merged: ChapterProgress = {
      ...base,
      ...patch,
      last_studied_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const breakdown = computeChapterMastery(merged, weights);
    const five = computeFivePillarMastery(merged);
    merged.mastery_score = breakdown.score;
    merged.status = breakdown.derivedStatus;
    merged.theory_pct = five.theoryPct;
    merged.practice_pct = five.practicePct;
    merged.pyq_pct = five.pyqPct;
    merged.revision_pct = five.revisionPct;
    merged.test_perf_pct = five.testPerfPct;
    merged.main_mastery_score = five.mainMastery;
    merged.adv_mastery_score = five.advMastery;
    merged.mastery_weights_version = five.weightsVersion;

    await mutateLocalAndEnqueue(
      user.id,
      'chapter_progress',
      merged.id,
      'upsert',
      merged as unknown as Record<string, unknown>,
    );

    await db.chapter_progress_history.put({
      id: crypto.randomUUID(),
      user_id: user.id,
      chapter_id: chapterId,
      source: 'manual',
      reason,
      previous_score: prevScore,
      new_score: merged.mastery_score,
      created_at: new Date().toISOString(),
    });
    trackProductEvent('syllabus_updated');
  };

  const enriched = useMemo(() => {
    return [...(chapters ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((ch) => {
        const prog = progressMap.get(ch.id);
        const mastery = prog
          ? computeChapterMastery(prog, weights)
          : { score: 0, foundationsPct: 0, practicePct: 0, revisionsPct: 0, testingPct: 0, derivedStatus: 'not_started' as ChapterStatus };
        const fivePillar = computeFivePillarMastery(prog ?? {}, {
          isMain: ch.is_main,
          isAdvanced: ch.is_advanced,
        });
        return { ch, prog, mastery, fivePillar };
      });
  }, [chapters, progressMap, weights]);

  const chemistryDivisions = useMemo(() => {
    return (['Physical', 'Organic', 'Inorganic'] as const).map((div) => {
      const items = enriched.filter(
        (e) =>
          e.ch.subject === 'Chemistry' &&
          (e.ch.division === div || e.ch.unit_name.toLowerCase().includes(div.toLowerCase())),
      );
      const avg = items.length ? Math.round(items.reduce((a, e) => a + e.mastery.score, 0) / items.length) : 0;
      return { div, count: items.length, avg };
    });
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched.filter(({ ch, prog, mastery }) => {
      if (subjectFilter !== 'All' && ch.subject !== subjectFilter) return false;
      if (subjectFilter === 'Chemistry' && chemDivisionFilter !== 'All') {
        const div = ch.division || (ch.unit_name.includes('Physical') ? 'Physical' : ch.unit_name.includes('Organic') ? 'Organic' : 'Inorganic');
        if (div !== chemDivisionFilter) return false;
      }
      if (examFilter === 'main' && !ch.is_main) return false;
      if (examFilter === 'advanced' && !ch.is_advanced) return false;
      if (statusFilter === 'weak') {
        const isWeak =
          mastery.derivedStatus === 'needs_improvement' ||
          prog?.weakness_level === 'high' ||
          prog?.weakness_level === 'medium';
        if (!isWeak) return false;
      } else if (statusFilter !== 'all' && mastery.derivedStatus !== statusFilter) {
        return false;
      }
      if (q && !`${ch.name} ${ch.unit_name} ${ch.topics.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [chemDivisionFilter, enriched, examFilter, query, statusFilter, subjectFilter]);

  const subjectCards = useMemo(() => {
    return SUBJECTS.map((sub) => {
      const items = enriched.filter((e) => e.ch.subject === sub);
      const avg = items.length ? Math.round(items.reduce((a, e) => a + e.mastery.score, 0) / items.length) : 0;
      const done = items.filter((e) => e.mastery.derivedStatus === 'completed').length;
      return { sub, total: items.length, avg, done };
    });
  }, [enriched]);

  const handleAddChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newName.trim()) return;
    const id = crypto.randomUUID();
    const row: SyllabusChapter = {
      id,
      user_id: user.id,
      subject: newSubject,
      name: newName.trim(),
      unit_name: newUnit.trim() || 'Custom',
      syllabus_version: SYLLABUS_VERSION,
      is_main: true,
      is_advanced: true,
      weightage_tier: 'medium',
      topics: newTopics
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      sort_order: (chapters?.length ?? 0) + 1,
      version: 1,
      updated_at: new Date().toISOString(),
      deleted_at: null,
    };
    await mutateLocalAndEnqueue(user.id, 'syllabus_chapters', id, 'upsert', row as unknown as Record<string, unknown>);
    setNewName('');
    setNewUnit('');
    setNewTopics('');
    setShowAddModal(false);
  };

  const handleImportSyllabusJson = async (file: File | undefined) => {
    if (!file || !user) return;
    const text = await file.text();
    const arr = JSON.parse(text);
    if (!Array.isArray(arr)) return;
    for (let i = 0; i < arr.length; i++) {
      const item = arr[i];
      if (!item?.name || !['Physics', 'Chemistry', 'Mathematics'].includes(item.subject)) continue;
      const id = crypto.randomUUID();
      const row: SyllabusChapter = {
        id,
        user_id: user.id,
        subject: item.subject,
        name: String(item.name).slice(0, 140),
        unit_name: String(item.unit_name || 'Imported'),
        syllabus_version: String(item.syllabus_version || 'Custom-Import'),
        is_main: item.is_main !== false,
        is_advanced: item.is_advanced !== false,
        weightage_tier: ['high', 'medium', 'low'].includes(item.weightage_tier) ? item.weightage_tier : 'medium',
        topics: Array.isArray(item.topics) ? item.topics.map(String) : [],
        sort_order: (chapters?.length ?? 0) + i + 1,
        version: 1,
        updated_at: new Date().toISOString(),
        deleted_at: null,
      };
      await mutateLocalAndEnqueue(user.id, 'syllabus_chapters', id, 'upsert', row as unknown as Record<string, unknown>);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Syllabus Tracker</h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {SYLLABUS_VERSION} · {SYLLABUS_NOTICE}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFormula((f) => !f)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs font-medium hover:border-[var(--border-strong)]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Mastery Formula
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs font-medium hover:border-[var(--border-strong)]">
            <Upload className="h-3.5 w-3.5" />
            Import JSON
            <input
              type="file"
              accept="application/json"
              className="sr-only"
              onChange={(e) => {
                void handleImportSyllabusJson(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Chapter
          </button>
        </div>
      </div>

      {/* Mastery Formula Panel */}
      {showFormula && (
        <Card className="border-blue-500/30 bg-blue-500/5">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
            <div className="flex-1">
              <h2 className="text-sm font-bold">Transparent Chapter Mastery Formula</h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Completing theory alone never marks a chapter as mastered. Mastery combines Foundations (Theory,
                Lectures, Notes, Examples), Practice (Practice, DPP, PYQ, Main, Adv), Revisions (R1–R3), and Testing &amp;
                Accuracy. Adjust weights below:
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-4">
                {(
                  [
                    ['foundations', 'Foundations %'],
                    ['practice', 'Practice %'],
                    ['revisions', 'Revisions %'],
                    ['testingAndAccuracy', 'Tests & Accuracy %'],
                  ] as const
                ).map(([k, label]) => (
                  <label key={k} className="block text-xs">
                    <span className="text-[var(--text-secondary)]">{label}</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={weights[k]}
                      onChange={(e) => setWeights({ ...weights, [k]: Number(e.target.value) })}
                      className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2.5 py-1.5 text-sm"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Subject Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        {subjectCards.map((s) => (
          <button
            key={s.sub}
            type="button"
            onClick={() => {
              const nextSub = subjectFilter === s.sub ? 'All' : s.sub;
              setSubjectFilter(nextSub);
              setMynoContext({ selectedSubject: nextSub === 'All' ? undefined : nextSub });
            }}
            className={`rounded-2xl border p-4 text-left transition ${
              subjectFilter === s.sub
                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold" style={{ color: SUB_COLORS[s.sub] }}>
                {s.sub}
              </span>
              <span className="font-mono-num text-lg font-bold">{s.avg}%</span>
            </div>
            <div className="mt-2">
              <ProgressBar value={s.avg} color={SUB_COLORS[s.sub]} />
            </div>
            <div className="mt-2 text-xs text-[var(--text-secondary)]">
              {s.done} / {s.total} chapters completed
            </div>
          </button>
        ))}
      </div>

      {/* Chemistry Physical / Organic / Inorganic Division Bar */}
      <div className="grid gap-3 sm:grid-cols-3">
        {chemistryDivisions.map((d) => {
          const active = subjectFilter === 'Chemistry' && chemDivisionFilter === d.div;
          return (
            <button
              key={d.div}
              type="button"
              onClick={() => {
                setSubjectFilter('Chemistry');
                setChemDivisionFilter(active ? 'All' : d.div);
              }}
              className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs transition ${
                active
                  ? 'border-[var(--chem)] bg-emerald-500/10 text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <span>
                <strong>{d.div} Chemistry</strong> ({d.count} ch)
              </span>
              <span className="font-mono-num font-bold text-[var(--chem)]">{d.avg}%</span>
            </button>
          );
        })}
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chapters, units, or topics..."
            aria-label="Search syllabus"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] py-2 pl-9 pr-3 text-sm"
          />
        </div>

        <select
          aria-label="Filter by exam"
          value={examFilter}
          onChange={(e) => setExamFilter(e.target.value as typeof examFilter)}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-sm"
        >
          <option value="all">Main &amp; Advanced</option>
          <option value="main">JEE Main</option>
          <option value="advanced">JEE Advanced</option>
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-sm"
        >
          <option value="all">All statuses</option>
          <option value="not_started">Not started</option>
          <option value="in_progress">In progress</option>
          <option value="theory_completed">Theory completed</option>
          <option value="practice_in_progress">Practice in progress</option>
          <option value="revision_due">Revision due</option>
          <option value="weak">Weak chapters</option>
          <option value="completed">Completed</option>
          <option value="needs_improvement">Needs improvement</option>
        </select>
      </div>

      {/* Chapter List */}
      {!chapters?.length ? (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="No chapters in your syllabus yet"
          description="Load the latest JEE Main & Advanced chapter catalog or add your own custom chapters."
          action={
            <button
              type="button"
              onClick={() => user && void seedInitialSyllabusIfEmpty(user.id)}
              className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white"
            >
              Load Standard JEE Catalog
            </button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="No chapters match your filters"
          description="Try clearing the search query or switching subject/status filters."
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map(({ ch, prog, mastery, fivePillar }) => {
            const p = prog ?? buildDefaultProgress(ch.id);
            const isOpen = expandedId === ch.id;
            const st = STATUS_LABELS[mastery.derivedStatus];
            const chHistory = (progressHistoryRows ?? []).filter((h) => h.chapter_id === ch.id).slice(0, 4);

            return (
              <Card key={ch.id} padding="p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: SUB_COLORS[ch.subject] }}
                      />
                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : ch.id)}
                        className="text-left text-sm font-bold text-[var(--text-primary)] hover:text-[var(--accent)]"
                      >
                        {ch.name}
                      </button>
                      <Badge tone={st.tone}>{st.label}</Badge>
                      {!ch.is_main && ch.is_advanced && <Badge tone="warn">Adv Only</Badge>}
                      {ch.is_main && !ch.is_advanced && <Badge tone="accent">Main Only</Badge>}
                    </div>
                    <div className="mt-1 text-xs text-[var(--text-secondary)]">
                      {ch.subject}
                      {ch.subject === 'Chemistry' && ch.division && ch.division !== 'General' ? ` (${ch.division})` : ''} ·{' '}
                      {ch.unit_name} · {ch.weightage_tier}
                      {fivePillar.mainMastery !== null ? ` · Main ${fivePillar.mainMastery}%` : ''}
                      {fivePillar.advMastery !== null ? ` · Adv ${fivePillar.advMastery}%` : ''}
                      {fivePillar.testPerfPct === null ? ' · Test Perf: Unknown' : ` · Test ${fivePillar.testPerfPct}%`}
                    </div>
                  </div>

                  {/* Quick Inline Check Pills */}
                  <div className="flex flex-wrap items-center gap-1">
                    {PROGRESS_CHECKBOXES.slice(0, 8).map((cb) => {
                      const active = Boolean(p[cb.key]);
                      return (
                        <button
                          key={cb.key}
                          type="button"
                          title={cb.label}
                          aria-pressed={active}
                          onClick={() => void saveProgress(ch.id, { [cb.key]: !active })}
                          className={`rounded-lg border px-2 py-1 font-mono-num text-[10px] font-semibold transition ${
                            active
                              ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {cb.short}
                        </button>
                      );
                    })}
                    <span className="ml-2 w-11 text-right font-mono-num text-sm font-bold text-[var(--text-primary)]">
                      {mastery.score}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : ch.id)}
                      aria-label={`Expand ${ch.name}`}
                      className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                    >
                      <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* Expanded Detailed Controls */}
                {isOpen && (
                  <div className="mt-4 space-y-4 border-t border-[var(--border-subtle)] pt-4">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6">
                      {PROGRESS_CHECKBOXES.map((cb) => {
                        const checked = Boolean(p[cb.key]);
                        return (
                          <label
                            key={cb.key}
                            className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => void saveProgress(ch.id, { [cb.key]: e.target.checked })}
                              className="accent-[var(--accent)]"
                            />
                            <span>{cb.label}</span>
                          </label>
                        );
                      })}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-5">
                      <label className="text-xs">
                        <span className="text-[var(--text-secondary)]">Tests Done</span>
                        <input
                          type="number"
                          min={0}
                          max={20}
                          value={p.chapter_tests_done}
                          onChange={(e) =>
                            void saveProgress(ch.id, { chapter_tests_done: Math.max(0, Number(e.target.value)) })
                          }
                          className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-1.5 text-sm"
                        />
                      </label>
                      <label className="text-xs">
                        <span className="text-[var(--text-secondary)]">Accuracy %</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={p.accuracy_pct ?? ''}
                          placeholder="Auto/Manual"
                          onChange={(e) =>
                            void saveProgress(ch.id, {
                              accuracy_pct: e.target.value === '' ? null : Number(e.target.value),
                            })
                          }
                          className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-1.5 text-sm"
                        />
                      </label>
                      <label className="text-xs">
                        <span className="text-[var(--text-secondary)]">Confidence (1-5)</span>
                        <select
                          value={p.confidence}
                          onChange={(e) => void saveProgress(ch.id, { confidence: Number(e.target.value) })}
                          className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-1.5 text-sm"
                        >
                          {[1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>
                              {n} / 5
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-xs">
                        <span className="text-[var(--text-secondary)]">Weakness</span>
                        <select
                          value={p.weakness_level}
                          onChange={(e) =>
                            void saveProgress(ch.id, { weakness_level: e.target.value as ChapterProgress['weakness_level'] })
                          }
                          className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-1.5 text-sm"
                        >
                          <option value="none">None</option>
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                        </select>
                      </label>
                      <label className="text-xs">
                        <span className="text-[var(--text-secondary)]">Priority</span>
                        <select
                          value={p.priority}
                          onChange={(e) =>
                            void saveProgress(ch.id, { priority: e.target.value as ChapterProgress['priority'] })
                          }
                          className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-1.5 text-sm"
                        >
                          <option value="high">High</option>
                          <option value="medium">Medium</option>
                          <option value="low">Low</option>
                        </select>
                      </label>
                    </div>

                    {/* 5-Pillar Breakdown & Recent Audit Trail */}
                    <div className="grid gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-[11px] sm:grid-cols-5">
                      <div>Theory: <strong>{fivePillar.theoryPct !== null ? `${fivePillar.theoryPct}%` : 'Unknown'}</strong></div>
                      <div>Practice: <strong>{fivePillar.practicePct !== null ? `${fivePillar.practicePct}%` : 'Unknown'}</strong></div>
                      <div>PYQs: <strong>{fivePillar.pyqPct !== null ? `${fivePillar.pyqPct}%` : 'Unknown'}</strong></div>
                      <div>Revision: <strong>{fivePillar.revisionPct !== null ? `${fivePillar.revisionPct}%` : 'Unknown'}</strong></div>
                      <div>Test Perf: <strong>{fivePillar.testPerfPct !== null ? `${fivePillar.testPerfPct}%` : 'Unknown'}</strong></div>
                    </div>

                    {chHistory.length > 0 && (
                      <div className="text-[11px] text-[var(--text-muted)]">
                        Recent updates:{' '}
                        {chHistory.map((h) => `${h.reason} (${h.previous_score ?? 0}% -> ${h.new_score ?? 0}%)`).join(' · ')}
                      </div>
                    )}

                    {/* Topic-Level Checklist */}
                    {ch.topics.length > 0 && (
                      <div>
                        <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                          Topic Checkpoints
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {ch.topics.map((topic) => {
                            const done = Boolean(p.topic_progress?.[topic]);
                            return (
                              <button
                                key={topic}
                                type="button"
                                onClick={() =>
                                  void saveProgress(ch.id, {
                                    topic_progress: { ...p.topic_progress, [topic]: !done },
                                  })
                                }
                                className={`rounded-lg border px-2.5 py-1 text-xs transition ${
                                  done
                                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-[var(--text-secondary)]'
                                }`}
                              >
                                {done ? '✓ ' : ''}
                                {topic}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                      <span>
                        Mastery breakdown: Foundations {mastery.foundationsPct}% · Practice {mastery.practicePct}% ·
                        Revisions {mastery.revisionsPct}% · Testing {mastery.testingPct}%
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          user &&
                          void mutateLocalAndEnqueue(
                            user.id,
                            'syllabus_chapters',
                            ch.id,
                            'delete',
                            ch as unknown as Record<string, unknown>,
                          )
                        }
                        className="inline-flex items-center gap-1 text-[var(--bad)] hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete chapter
                      </button>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Add Chapter Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <form
            onSubmit={handleAddChapter}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-6 shadow-2xl"
          >
            <h3 className="text-lg font-bold">Add Custom Chapter</h3>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Subject</label>
              <select
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value as Subject)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
              >
                {SUBJECTS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Chapter Name</label>
              <input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Rigid Body Dynamics"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Unit</label>
              <input
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value)}
                placeholder="e.g. Mechanics"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Topics (comma separated)</label>
              <input
                value={newTopics}
                onChange={(e) => setNewTopics(e.target.value)}
                placeholder="Moment of Inertia, Torque, Rolling"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button type="submit" className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white">
                Add Chapter
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
