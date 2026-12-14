import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Clock,
  Cpu,
  FileBarChart2,
  FileText,
  Flag,
  Layers,
  Loader2,
  Play,
  Sparkles,
  Target,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge, Card, EmptyState, ProgressBar, SkeletonCard, StatCard } from '../../components/ui/Card';
import { useAuth } from '../../hooks/useAuth';
import { useFocusTimer } from '../../hooks/useFocusTimer';
import { useAppStore } from '../../stores/useAppStore';
import { db } from '../../lib/offline/db';
import { generateGroqInsight, type GroqInsightResult } from '../../services/platformService';
import {
  aggregateStudyHoursByDay,
  computeChapterMastery,
  computePracticeAccuracy,
  computeTestAnalytics,
  formatHoursMinutes,
  toLocalDateKey,
} from '../../lib/analytics/calculations';
import type { Subject } from '../../types/domain';

const SUBJECTS: Subject[] = ['Physics', 'Chemistry', 'Mathematics'];
const SUB_COLORS: Record<Subject, string> = {
  Physics: 'var(--phys)',
  Chemistry: 'var(--chem)',
  Mathematics: 'var(--math)',
};

export function OverviewPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const { timer, start } = useFocusTimer(user?.id);
  const { openMynoWithPrompt, setMynoContext, setRightPanel } = useAppStore();
  const [groqInsight, setGroqInsight] = useState<GroqInsightResult | null>(null);
  const [groqBusy, setGroqBusy] = useState(false);
  const [groqStatusNote, setGroqStatusNote] = useState<string | null>(null);
  const tz = profile?.timezone || 'Asia/Kolkata';
  const todayKey = toLocalDateKey(new Date(), tz);

  useEffect(() => {
    setMynoContext({ route: '/app', pageLabel: 'Overview' });
  }, [setMynoContext]);

  const sessions = useLiveQuery(
    async () =>
      user ? db.study_sessions.where('user_id').equals(user.id).and((s) => !s.deleted_at).toArray() : undefined,
    [user?.id],
  );
  const chapters = useLiveQuery(
    async () =>
      user ? db.syllabus_chapters.where('user_id').equals(user.id).and((c) => !c.deleted_at).toArray() : undefined,
    [user?.id],
  );
  const progressRows = useLiveQuery(
    async () =>
      user ? db.chapter_progress.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray() : undefined,
    [user?.id],
  );
  const tasks = useLiveQuery(
    async () => (user ? db.tasks.where('user_id').equals(user.id).and((t) => !t.deleted_at).toArray() : undefined),
    [user?.id],
  );
  const tests = useLiveQuery(
    async () => (user ? db.tests.where('user_id').equals(user.id).and((t) => !t.deleted_at).toArray() : undefined),
    [user?.id],
  );
  const papers = useLiveQuery(
    async () =>
      user ? db.test_papers.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray() : undefined,
    [user?.id],
  );
  const mistakes = useLiveQuery(
    async () => (user ? db.mistakes.where('user_id').equals(user.id).and((m) => !m.deleted_at).toArray() : undefined),
    [user?.id],
  );
  const backlogs = useLiveQuery(
    async () =>
      user ? db.backlog_items.where('user_id').equals(user.id).and((b) => !b.deleted_at).toArray() : undefined,
    [user?.id],
  );
  const practiceLogs = useLiveQuery(
    async () =>
      user ? db.practice_logs.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray() : undefined,
    [user?.id],
  );

  const isLoading =
    !sessions || !chapters || !progressRows || !tasks || !tests || !papers || !mistakes || !backlogs || !practiceLogs;

  const computed = useMemo(() => {
    if (isLoading) return null;

    const byDay = aggregateStudyHoursByDay(sessions, tz);
    const todaySec = byDay[todayKey]?.totalSeconds ?? 0;
    const goalHours = profile?.daily_study_goal_hours ?? 10;
    const goalPct = Math.min(100, Math.round((todaySec / (goalHours * 3600)) * 100));

    const last7Days = Array.from({ length: 7 }).map((_, idx) => {
      const d = new Date(Date.now() - (6 - idx) * 86400_000);
      const key = toLocalDateKey(d, tz);
      const dayStats = byDay[key];
      return {
        day: d.toLocaleDateString('en-IN', { weekday: 'short', timeZone: tz }),
        hours: Math.round(((dayStats?.totalSeconds ?? 0) / 3600) * 10) / 10,
      };
    });

    const progMap = new Map(progressRows.map((p) => [p.chapter_id, p]));
    const subjectStats = SUBJECTS.map((sub) => {
      const subCh = chapters.filter((c) => c.subject === sub);
      const sum = subCh.reduce((acc, ch) => {
        const p = progMap.get(ch.id);
        return acc + (p ? computeChapterMastery(p).score : 0);
      }, 0);
      return {
        subject: sub,
        count: subCh.length,
        avgMastery: subCh.length ? Math.round(sum / subCh.length) : 0,
      };
    });
    const overallMastery = chapters.length
      ? Math.round(subjectStats.reduce((a, s) => a + s.avgMastery * s.count, 0) / chapters.length)
      : 0;

    const pendingTasks = tasks
      .filter((t) => t.status === 'pending' && (!t.due_date || t.due_date <= todayKey))
      .sort((a, b) => ({ H: 0, M: 1, L: 2 }[a.priority] - { H: 0, M: 1, L: 2 }[b.priority]));
    const todayTasks = tasks.filter((t) => !t.due_date || t.due_date === todayKey);
    const todayTasksDone = todayTasks.filter((t) => t.status === 'done').length;

    const upcomingTests = tests
      .filter((t) => t.test_date >= todayKey && (t.is_draft || t.marks_obtained === null))
      .sort((a, b) => (a.test_date < b.test_date ? -1 : 1));
    const scoredTests = tests
      .filter((t) => !t.is_draft && t.marks_obtained !== null)
      .sort((a, b) => (a.test_date < b.test_date ? 1 : -1));
    const latestTest = scoredTests[0] ?? null;
    const latestAnalytics = latestTest ? computeTestAnalytics(latestTest, papers) : null;

    const openBacklog = backlogs.filter((b) => b.status !== 'completed');
    const dueMistakes = mistakes.filter(
      (m) => m.status !== 'reattempted_ok' && (!m.next_review_date || m.next_review_date <= todayKey),
    );
    const dueChapters = chapters.filter((c) => {
      const p = progMap.get(c.id);
      return p && computeChapterMastery(p).derivedStatus === 'revision_due';
    });

    const practiceSummary = computePracticeAccuracy(practiceLogs);

    let insightTitle = 'Begin logging sessions to activate myno AI diagnostics';
    let insightAction = 'Run a 50-minute focus block or log your first practice set to establish your baseline.';
    if (dueMistakes.length >= 3) {
      insightTitle = `${dueMistakes.length} mistakes are ready for spaced reattempt`;
      insightAction = `Review "${dueMistakes[0].chapter_name}" (${dueMistakes[0].category}) before your next timed mock.`;
    } else if (openBacklog.length > 0) {
      const topBacklog = [...openBacklog].sort((a, b) => b.computed_priority_score - a.computed_priority_score)[0];
      insightTitle = `Top backlog priority: ${topBacklog.title} (${topBacklog.computed_priority_score}/100)`;
      insightAction = topBacklog.priority_factors?.explanation || 'Assign a 45-minute block in Today or Planner.';
    } else if (latestTest && latestAnalytics && latestAnalytics.accuracyPct !== null && latestAnalytics.accuracyPct < 75) {
      insightTitle = `${latestTest.name} accuracy was ${latestAnalytics.accuracyPct}%`;
      insightAction = 'Ask myno AI to analyze negative-marking errors across subjects.';
    } else if (todaySec > 0) {
      const lowestSub = subjectStats.slice().sort((a, b) => a.avgMastery - b.avgMastery)[0]?.subject || 'Physics';
      insightTitle = `Logged ${formatHoursMinutes(todaySec)} today (${goalPct}% of goal)`;
      insightAction = `Next balanced priority: allocate a focused block to ${lowestSub}.`;
    }

    const mainDaysLeft = profile?.jee_main_date
      ? Math.max(0, Math.ceil((Date.parse(profile.jee_main_date) - Date.parse(todayKey)) / 86400_000))
      : null;

    const isFreshWorkspace = sessions.length === 0 && tests.length === 0 && practiceLogs.length === 0;

    return {
      todaySec,
      goalHours,
      goalPct,
      last7Days,
      subjectStats,
      overallMastery,
      pendingTasks,
      todayTasksDone,
      todayTasksTotal: todayTasks.length,
      upcomingTests,
      latestTest,
      latestAnalytics,
      openBacklog,
      dueMistakes,
      dueChapters,
      practiceSummary,
      insightTitle,
      insightAction,
      mainDaysLeft,
      isFreshWorkspace,
    };
  }, [backlogs, chapters, isLoading, mistakes, papers, practiceLogs, profile, progressRows, sessions, tasks, tests, todayKey, tz]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  if (isLoading || !computed) {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <SkeletonCard lines={4} />
          <SkeletonCard lines={4} />
          <SkeletonCard lines={4} />
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      {/* Top Greeting & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
            {greeting}, {profile?.display_name || 'Aspirant'}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {new Date().toLocaleDateString('en-IN', {
              weekday: 'long',
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              timeZone: tz,
            })}{' '}
            · JEE {profile?.target_year || 2028} ({profile?.target_exams?.join(' + ') || 'Main & Advanced'})
            {computed.mainDaysLeft !== null && (
              <span className="ml-2 font-mono-num font-semibold text-[var(--accent-cyan)]">
                · {computed.mainDaysLeft}d to JEE Main
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => (timer.isRunning ? navigate('/app/today') : void start())}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--accent-electric)]"
          >
            <Play className="h-4 w-4" />
            {timer.isRunning ? 'Focus Active' : 'Start Focus'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/app/practice')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-sm font-medium hover:border-[var(--border-strong)]"
          >
            <Target className="h-4 w-4 text-[var(--accent-cyan)]" />
            Log Practice
          </button>
          <button
            type="button"
            onClick={() => navigate('/app/reports')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-sm font-medium hover:border-[var(--border-strong)]"
          >
            <FileBarChart2 className="h-4 w-4 text-[var(--accent-fg)]" />
            Report Cards
          </button>
        </div>
      </div>

      {/* Fresh Workspace Welcome Banner */}
      {computed.isFreshWorkspace && (
        <Card className="border-[var(--accent-electric)]/30 bg-[var(--accent-soft)]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-cyan)]">
                Clean Workspace Ready
              </p>
              <h2 className="mt-1 font-display text-lg font-bold">Start tracking your real JEE 2028 telemetry</h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                No fake sample figures are shown inside your account. Run your first focus block, mark completed
                chapters in Syllabus, or enter a Quizrr mock test to populate live charts.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => navigate('/app/today')}
                className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-electric)]"
              >
                Open Today&apos;s Plan
              </button>
              <button
                type="button"
                onClick={() => navigate('/app/tests?new=1')}
                className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 py-2 text-xs font-semibold"
              >
                Add First Mock
              </button>
            </div>
          </div>
        </Card>
      )}

      {/* Main KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Today's Study"
          value={formatHoursMinutes(computed.todaySec)}
          subtext={`${computed.goalPct}% of ${computed.goalHours}h goal`}
          icon={<Clock className="h-4 w-4" />}
          tone="accent"
          onClick={() => navigate('/app/today')}
        />
        <StatCard
          label="Today's Goal Tasks"
          value={`${computed.todayTasksDone}/${computed.todayTasksTotal}`}
          subtext={`${computed.pendingTasks.length} pending`}
          icon={<Calendar className="h-4 w-4" />}
          tone={computed.pendingTasks.length === 0 ? 'ok' : 'default'}
          onClick={() => navigate('/app/today')}
        />
        <StatCard
          label="Syllabus Mastery"
          value={`${computed.overallMastery}%`}
          subtext={`${chapters?.length ?? 0} chapters`}
          icon={<BookOpen className="h-4 w-4" />}
          tone="ok"
          onClick={() => navigate('/app/syllabus')}
        />
        <StatCard
          label="Upcoming Test"
          value={computed.upcomingTests[0] ? computed.upcomingTests[0].name : 'None'}
          subtext={computed.upcomingTests[0] ? computed.upcomingTests[0].test_date : 'Schedule a mock'}
          icon={<FileText className="h-4 w-4" />}
          onClick={() => navigate('/app/tests')}
        />
        <StatCard
          label="Open Backlog"
          value={computed.openBacklog.length}
          subtext={computed.openBacklog.length ? 'Sorted by priority' : 'All clear'}
          icon={<Layers className="h-4 w-4" />}
          tone={computed.openBacklog.length > 5 ? 'warn' : 'default'}
          onClick={() => navigate('/app/backlogs')}
        />
        <StatCard
          label="Latest Mock"
          value={
            computed.latestAnalytics?.totalMarksObtained !== null && computed.latestAnalytics
              ? `${computed.latestAnalytics.totalMarksObtained}/${computed.latestAnalytics.totalMaxMarks}`
              : '—'
          }
          subtext={
            computed.latestTest
              ? `${computed.latestTest.exam_type} · ${computed.latestAnalytics?.accuracyPct ?? '—'}% acc`
              : 'No scored tests yet'
          }
          icon={<Target className="h-4 w-4" />}
          onClick={() => navigate('/app/tests')}
        />
      </div>

      {/* Analytics + Subject Mastery */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold">7-Day Study Trend</h2>
              <p className="text-xs text-[var(--text-secondary)]">Computed directly from focus sessions</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/app/analytics')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-fg)] hover:underline"
            >
              Full analytics <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={computed.last7Days}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="day" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="hours" fill="var(--accent-electric)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-bold">Subject Mastery</h2>
            <button
              type="button"
              onClick={() => navigate('/app/syllabus')}
              className="text-xs font-medium text-[var(--accent-fg)] hover:underline"
            >
              Open Syllabus
            </button>
          </div>
          <div className="space-y-4">
            {computed.subjectStats.map((s) => (
              <div key={s.subject} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">{s.subject}</span>
                  <span className="font-mono-num font-semibold">{s.avgMastery}%</span>
                </div>
                <ProgressBar value={s.avgMastery} color={SUB_COLORS[s.subject]} label={`${s.subject} mastery`} />
                <div className="text-xs text-[var(--text-muted)]">{s.count} chapters tracked</div>
              </div>
            ))}
          </div>

          <div className="mt-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
            <div className="text-xs font-medium text-[var(--text-secondary)]">Practice Accuracy</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="font-mono-num text-lg font-bold text-[var(--text-primary)]">
                {computed.practiceSummary.attempted ? `${computed.practiceSummary.accuracyPct}%` : '—'}
              </span>
              <span className="text-xs text-[var(--text-muted)]">
                {computed.practiceSummary.attempted} Qs logged
              </span>
            </div>
          </div>
        </Card>
      </div>

      {/* Daily Plan, Revision Due, and Contextual myno AI Card */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-bold">Priority Tasks</h2>
            <button
              type="button"
              onClick={() => navigate('/app/today')}
              className="text-xs font-medium text-[var(--accent-fg)] hover:underline"
            >
              Today View
            </button>
          </div>
          {computed.pendingTasks.length === 0 ? (
            <EmptyState
              icon={<Calendar className="h-5 w-5" />}
              title="No pending tasks for today"
              description="Add study blocks in Today or Planner to structure your schedule."
              action={
                <button
                  type="button"
                  onClick={() => navigate('/app/today')}
                  className="rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white"
                >
                  Plan Today
                </button>
              }
            />
          ) : (
            <ul className="space-y-2.5">
              {computed.pendingTasks.slice(0, 5).map((task) => (
                <li
                  key={task.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{task.title}</div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      {task.subject || 'General'} · {task.estimated_minutes}m
                    </div>
                  </div>
                  <Badge tone={task.priority === 'H' ? 'bad' : task.priority === 'M' ? 'warn' : 'neutral'}>
                    {task.priority}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-bold">Revision &amp; Reattempts Due</h2>
            <button
              type="button"
              onClick={() => navigate('/app/mistakes')}
              className="text-xs font-medium text-[var(--accent-fg)] hover:underline"
            >
              Mistake Notebook
            </button>
          </div>
          {computed.dueMistakes.length === 0 && computed.dueChapters.length === 0 ? (
            <EmptyState
              icon={<Flag className="h-5 w-5" />}
              title="No overdue revisions"
              description="Due mistakes and chapters studied >14 days ago surface here automatically."
            />
          ) : (
            <div className="space-y-2.5">
              {computed.dueMistakes.slice(0, 3).map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{m.chapter_name}</div>
                    <div className="truncate text-xs text-[var(--text-secondary)]">
                      {m.subject} · {m.category}
                    </div>
                  </div>
                  <Badge tone="warn">Reattempt</Badge>
                </div>
              ))}
              {computed.dueChapters.slice(0, 2).map((ch) => (
                <div
                  key={ch.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{ch.name}</div>
                    <div className="text-xs text-[var(--text-secondary)]">{ch.subject}</div>
                  </div>
                  <Badge tone="accent">Revision Due</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="border-[var(--accent-electric)]/30 bg-gradient-to-br from-[rgba(52,120,246,0.12)] via-[var(--bg-card)] to-[rgba(112,216,255,0.05)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--accent-cyan)]">
              <Cpu className="h-4 w-4" />
              Groq Insights &amp; Myno AI
            </div>
            <button
              type="button"
              onClick={async () => {
                setGroqBusy(true);
                setGroqStatusNote(null);
                try {
                  // Send ONLY privacy-filtered numerical summary metrics (never names, emails, or keys)
                  const res = await generateGroqInsight('dashboard', {
                    todayStudyMinutes: Math.round(computed.todaySec / 60),
                    dailyGoalHours: computed.goalHours,
                    goalPct: computed.goalPct,
                    overallMasteryPct: computed.overallMastery,
                    practiceAttempted: computed.practiceSummary.attempted,
                    practiceAccuracyPct: computed.practiceSummary.accuracyPct,
                    openBacklogCount: computed.openBacklog.length,
                    dueMistakesCount: computed.dueMistakes.length,
                    latestMockPct: computed.latestAnalytics?.percentage ?? null,
                  });
                  if (!res.configured) {
                    setGroqStatusNote('GROQ_API_KEY is not configured in Supabase Edge Function secrets yet. Showing deterministic insight.');
                  } else {
                    setGroqInsight(res);
                  }
                } catch (err) {
                  setGroqStatusNote(err instanceof Error ? err.message : 'Groq insight unavailable.');
                } finally {
                  setGroqBusy(false);
                }
              }}
              disabled={groqBusy}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {groqBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Refresh Groq'}
            </button>
          </div>

          <h2 className="mt-3 font-display text-base font-bold text-[var(--text-primary)]">
            {groqInsight?.insight?.headline || computed.insightTitle}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            {groqInsight?.insight?.summary || computed.insightAction}
          </p>
          {groqInsight?.insight?.recommendation && (
            <p className="mt-2 text-xs text-[var(--accent-cyan)]">
              Next: {groqInsight.insight.recommendation}
            </p>
          )}
          {groqStatusNote && <p className="mt-2 text-[11px] text-amber-300">{groqStatusNote}</p>}

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                openMynoWithPrompt(
                  'mentor',
                  groqInsight?.insight?.summary
                    ? `Discuss this Groq analytical insight with me: "${groqInsight.insight.summary}"`
                    : 'Analyze my current preparation bottlenecks and suggest concrete next steps.',
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-electric)]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Discuss with Myno AI
            </button>
            <button
              type="button"
              onClick={() => setRightPanel('quick_actions', 'Contextual Preparation Actions')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-medium hover:border-[var(--border-strong)]"
            >
              Quick Panel
            </button>
          </div>
        </Card>
      </div>
    </motion.div>
  );
}
