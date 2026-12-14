import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ExternalLink, Plus, Sparkles, Target, Trash2 } from 'lucide-react';
import { Badge, Card, EmptyState, StatCard } from '../../components/ui/Card';
import { useAuth } from '../../hooks/useAuth';
import { db } from '../../lib/offline/db';
import { mutateLocalAndEnqueue } from '../../lib/offline/syncEngine';
import { computePracticeAccuracy } from '../../lib/analytics/calculations';
import { practiceLogSchema } from '../../lib/validation/schemas';
import { trackProductEvent } from '../../services/analyticsTracker';
import type { PracticeLog, PracticeSource, Subject } from '../../types/domain';

const SUBJECTS: Subject[] = ['Physics', 'Chemistry', 'Mathematics'];
const SOURCES: PracticeSource[] = ['Marks App', 'Coaching', 'Books', 'DPP', 'PYQ', 'Coaching Sheet', 'Module', 'Self-Practice', 'Online', 'Custom'];

export function PracticePage() {
  const { user } = useAuth();
  const today = new Date().toISOString().slice(0, 10);

  const [subject, setSubject] = useState<Subject>('Physics');
  const [chapter, setChapter] = useState('');
  const [topic, setTopic] = useState('');
  const [practiceDate, setPracticeDate] = useState(today);
  const [source, setSource] = useState<PracticeSource>('Marks App');
  const [relevance, setRelevance] = useState<'JEE Main' | 'JEE Advanced' | 'Both'>('JEE Main');
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard' | 'Mixed'>('Medium');
  const [attempted, setAttempted] = useState(25);
  const [correct, setCorrect] = useState(20);
  const [incorrect, setIncorrect] = useState(5);
  const [timeMin, setTimeMin] = useState(45);
  const [filterSub, setFilterSub] = useState<'All' | Subject>('All');
  const [error, setError] = useState<string | null>(null);
  const [naturalCmd, setNaturalCmd] = useState('');
  const [showDetailed, setShowDetailed] = useState(false);

  const logs = useLiveQuery(
    async () =>
      user
        ? db.practice_logs.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray()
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

  const chapterSuggestions = useMemo(
    () => (chapters ?? []).filter((c) => c.subject === subject).map((c) => c.name),
    [chapters, subject],
  );

  const activeLogs = useMemo(
    () => [...(logs ?? [])].sort((a, b) => (a.practice_date < b.practice_date ? 1 : -1)),
    [logs],
  );

  const weekAgo = new Date(Date.now() - 6 * 86400_000).toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 29 * 86400_000).toISOString().slice(0, 10);

  const allSummary = useMemo(() => computePracticeAccuracy(activeLogs), [activeLogs]);
  const weekSummary = useMemo(
    () => computePracticeAccuracy(activeLogs.filter((l) => l.practice_date >= weekAgo)),
    [activeLogs, weekAgo],
  );
  const monthSummary = useMemo(
    () => computePracticeAccuracy(activeLogs.filter((l) => l.practice_date >= monthAgo)),
    [activeLogs, monthAgo],
  );

  const chapterBreakdown = useMemo(() => {
    const map = new Map<string, { subject: Subject; chapter: string; attempted: number; correct: number }>();
    for (const l of activeLogs) {
      const key = `${l.subject}|${l.chapter_name}`;
      const cur = map.get(key) || { subject: l.subject, chapter: l.chapter_name, attempted: 0, correct: 0 };
      cur.attempted += l.attempted;
      cur.correct += l.correct;
      map.set(key, cur);
    }
    return Array.from(map.values())
      .map((c) => ({ ...c, accuracy: c.attempted ? Math.round((c.correct / c.attempted) * 100) : 0 }))
      .sort((a, b) => a.accuracy - b.accuracy);
  }, [activeLogs]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);

    const parsed = practiceLogSchema.safeParse({
      subject,
      chapter_name: chapter,
      topic_name: topic,
      practice_date: practiceDate,
      source,
      relevance,
      difficulty,
      attempted,
      correct,
      incorrect,
      time_spent_minutes: timeMin,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Check practice counts.');
      return;
    }

    const id = crypto.randomUUID();
    const row: PracticeLog = {
      id,
      user_id: user.id,
      ...parsed.data,
      unattempted: Math.max(0, parsed.data.attempted - parsed.data.correct - parsed.data.incorrect),
      version: 1,
      updated_at: new Date().toISOString(),
      deleted_at: null,
    };
    await mutateLocalAndEnqueue(user.id, 'practice_logs', id, 'upsert', row as unknown as Record<string, unknown>);
    trackProductEvent('practice_logged', { relevance });
    setChapter('');
    setTopic('');
  };

  const handleParseNaturalCommand = () => {
    const raw = naturalCmd.trim();
    if (!raw) return;
    const subMatch = raw.match(/\b(Physics|Chemistry|Mathematics|Maths)\b/i);
    if (subMatch) {
      setSubject(/maths/i.test(subMatch[1]) ? 'Mathematics' : (subMatch[1].charAt(0).toUpperCase() + subMatch[1].slice(1).toLowerCase()) as Subject);
    }
    const chMatch = raw.match(/from\s+([A-Za-z0-9\s&-]{3,40})(?:\s+today|:|,)/i);
    if (chMatch) setChapter(chMatch[1].trim());
    const totMatch = raw.match(/(\d+)\s+(?:[A-Za-z]+\s+)?questions?/i);
    const corMatch = raw.match(/(\d+)\s+correct/i);
    const incMatch = raw.match(/(\d+)\s+incorrect/i);
    if (totMatch) setAttempted(Number(totMatch[1]));
    if (corMatch) setCorrect(Number(corMatch[1]));
    if (incMatch) setIncorrect(Number(incMatch[1]));
    setShowDetailed(true);
  };

  const visibleLogs = activeLogs.filter((l) => filterSub === 'All' || l.subject === filterSub);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Practice Log</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Track external question practice from Marks App, coaching sheets, DPPs, and books. CanonEvent never replaces your question bank.
          </p>
        </div>
        <a
          href="https://web.getmarks.app/"
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackProductEvent('marks_app_shortcut_clicked')}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[var(--accent-electric)]"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Open Marks App
        </a>
      </div>

      {/* Natural-Language Quick Command Extractor */}
      <Card className="border-[var(--accent-electric)]/25 bg-[var(--accent-soft)]">
        <div className="flex flex-wrap items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent-cyan)]" />
          <input
            value={naturalCmd}
            onChange={(e) => setNaturalCmd(e.target.value)}
            placeholder='Try: "I solved 60 Physics questions from Electrostatics today: 42 correct, 12 incorrect and 6 skipped"'
            className="min-w-[240px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={handleParseNaturalCommand}
            className="rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-electric)]"
          >
            Extract &amp; Preview
          </button>
          <button
            type="button"
            onClick={() => setShowDetailed((d) => !d)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs font-medium"
          >
            {showDetailed ? 'Compact Form' : 'Expand Details'}
          </button>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="All Time Solved"
          value={allSummary.attempted}
          subtext={`${allSummary.accuracyPct}% accuracy`}
          tone="accent"
        />
        <StatCard
          label="Last 7 Days"
          value={weekSummary.attempted}
          subtext={`${weekSummary.accuracyPct}% accuracy`}
        />
        <StatCard
          label="Last 30 Days"
          value={monthSummary.attempted}
          subtext={`${monthSummary.accuracyPct}% accuracy`}
        />
        <StatCard
          label="Weakest Chapter"
          value={chapterBreakdown[0] ? `${chapterBreakdown[0].accuracy}%` : '—'}
          subtext={chapterBreakdown[0] ? chapterBreakdown[0].chapter : 'Log sessions with chapter'}
          tone={chapterBreakdown[0] && chapterBreakdown[0].accuracy < 60 ? 'bad' : 'default'}
        />
      </div>

      <Card>
        <h2 className="mb-3 text-base font-semibold">Quick Log Practice Session</h2>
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
              list="prac-ch-list"
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
              placeholder="Chapter *"
              aria-label="Chapter"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <datalist id="prac-ch-list">
              {chapterSuggestions.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>

            <select
              aria-label="Source"
              value={source}
              onChange={(e) => setSource(e.target.value as PracticeSource)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            >
              {SOURCES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>

            <input
              type="date"
              aria-label="Date"
              value={practiceDate}
              onChange={(e) => setPracticeDate(e.target.value)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-6">
            <label className="text-xs">
              <span className="text-[var(--text-secondary)]">Total Qs</span>
              <input
                type="number"
                min={1}
                value={attempted}
                onChange={(e) => setAttempted(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-1.5 text-sm"
              />
            </label>
            <label className="text-xs">
              <span className="text-[var(--text-secondary)]">Correct</span>
              <input
                type="number"
                min={0}
                value={correct}
                onChange={(e) => setCorrect(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-1.5 text-sm"
              />
            </label>
            <label className="text-xs">
              <span className="text-[var(--text-secondary)]">Incorrect</span>
              <input
                type="number"
                min={0}
                value={incorrect}
                onChange={(e) => setIncorrect(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-1.5 text-sm"
              />
            </label>
            <label className="text-xs">
              <span className="text-[var(--text-secondary)]">Minutes</span>
              <input
                type="number"
                min={0}
                value={timeMin}
                onChange={(e) => setTimeMin(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-1.5 text-sm"
              />
            </label>
            <label className="text-xs">
              <span className="text-[var(--text-secondary)]">Relevance</span>
              <select
                value={relevance}
                onChange={(e) => setRelevance(e.target.value as typeof relevance)}
                className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-1.5 text-sm"
              >
                <option>JEE Main</option>
                <option>JEE Advanced</option>
                <option>Both</option>
              </select>
            </label>
            <label className="text-xs">
              <span className="text-[var(--text-secondary)]">Difficulty</span>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}
                className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-1.5 text-sm"
              >
                <option>Easy</option>
                <option>Medium</option>
                <option>Hard</option>
                <option>Mixed</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {[10, 20, 30, 50, 75].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setAttempted(preset);
                    setCorrect(Math.round(preset * 0.8));
                    setIncorrect(preset - Math.round(preset * 0.8));
                  }}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono-num text-xs"
                >
                  {preset} Qs
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Log Practice
            </button>
          </div>
        </form>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold">Practice History</h2>
            <select
              value={filterSub}
              onChange={(e) => setFilterSub(e.target.value as 'All' | Subject)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2.5 py-1 text-xs"
            >
              <option value="All">All subjects</option>
              {SUBJECTS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>

          {visibleLogs.length === 0 ? (
            <EmptyState
              icon={<Target className="h-5 w-5" />}
              title="No practice sessions logged"
              description="Log DPPs, PYQs, or module sets above to track your question accuracy."
            />
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {visibleLogs.slice(0, 30).map((l) => {
                const denom = l.correct + l.incorrect || l.attempted;
                const acc = denom ? Math.round((l.correct / denom) * 100) : 0;
                return (
                  <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{l.chapter_name}</span>
                        <Badge tone="neutral">{l.source}</Badge>
                        <Badge tone="accent">{l.relevance}</Badge>
                      </div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        {l.subject} · {l.practice_date} · {l.difficulty} · {l.time_spent_minutes}m
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num text-sm font-semibold">
                        {l.correct}/{l.attempted} ({acc}%)
                      </span>
                      <button
                        type="button"
                        aria-label="Delete practice log"
                        onClick={() =>
                          user &&
                          void mutateLocalAndEnqueue(
                            user.id,
                            'practice_logs',
                            l.id,
                            'delete',
                            l as unknown as Record<string, unknown>,
                          )
                        }
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--bad)]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="mb-3 text-base font-semibold">Chapter Accuracy Ranking</h2>
          {chapterBreakdown.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No chapter practice stats yet.</p>
          ) : (
            <div className="space-y-2.5">
              {chapterBreakdown.slice(0, 10).map((c) => (
                <div
                  key={`${c.subject}-${c.chapter}`}
                  className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{c.chapter}</div>
                    <div className="text-[var(--text-muted)]">
                      {c.subject} · {c.attempted} Qs
                    </div>
                  </div>
                  <span
                    className={`font-mono-num font-bold ${
                      c.accuracy < 60 ? 'text-[var(--bad)]' : c.accuracy < 75 ? 'text-[var(--warn)]' : 'text-[var(--ok)]'
                    }`}
                  >
                    {c.accuracy}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
