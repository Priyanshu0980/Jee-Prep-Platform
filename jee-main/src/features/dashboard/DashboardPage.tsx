import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Clock,
  FileText,
  Flag,
  Layers,
  Play,
  Sparkles,
  Target,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge, Card, EmptyState, ProgressBar, SkeletonCard, StatCard } from '../../components/ui/Card';
import { useAuth } from '../../hooks/useAuth';
import { useFocusTimer } from '../../hooks/useFocusTimer';
import { db } from '../../lib/offline/db';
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

export function DashboardPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const { timer, start } = useFocusTimer(user?.id);
  const tz = profile?.timezone || 'Asia/Kolkata';
  const todayKey = toLocalDateKey(new Date(), tz);

  const sessions = useLiveQuery(
    async () =>
      user
        ? db.study_sessions.where('user_id').equals(user.id).and((s) => !s.deleted_at).toArray()
        : undefined,
    [user?.id],
  );
  const chapters = useLiveQuery(
    async () =>
      user
        ? db.syllabus_chapters.where('user_id').equals(user.id).and((c) => !c.deleted_at).toArray()
        : undefined,
    [user?.id],
  );
  const progressRows = useLiveQuery(
    async () =>
      user
        ? db.chapter_progress.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray()
        : undefined,
    [user?.id],
  );
  const tasks = useLiveQuery(
    async () =>
      user
        ? db.tasks.where('user_id').equals(user.id).and((t) => !t.deleted_at).toArray()
        : undefined,
    [user?.id],
  );
  const tests = useLiveQuery(
    async () =>
      user
        ? db.tests.where('user_id').equals(user.id).and((t) => !t.deleted_at).toArray()
        : undefined,
    [user?.id],
  );
  const papers = useLiveQuery(
    async () =>
      user
        ? db.test_papers.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray()
        : undefined,
    [user?.id],
  );
  const mistakes = useLiveQuery(
    async () =>
      user
        ? db.mistakes.where('user_id').equals(user.id).and((m) => !m.deleted_at).toArray()
        : undefined,
    [user?.id],
  );
  const backlogs = useLiveQuery(
    async () =>
      user
        ? db.backlog_items.where('user_id').equals(user.id).and((b) => !b.deleted_at).toArray()
        : undefined,
    [user?.id],
  );
  const practiceLogs = useLiveQuery(
    async () =>
      user
        ? db.practice_logs.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray()
        : undefined,
    [user?.id],
  );

  const isLoading = !sessions || !chapters || !progressRows || !tasks || !tests || !papers || !mistakes || !backlogs || !practiceLogs;

  const computed = useMemo(() => {
    if (isLoading) return null;

    const byDay = aggregateStudyHoursByDay(sessions, tz);
    const todaySec = byDay[todayKey]?.totalSeconds ?? 0;
    const goalHours = profile?.daily_study_goal_hours ?? 10;
    const goalPct = Math.min(100, Math.round((todaySec / (goalHours * 3600)) * 100));

    // Last 7 days bar data
    const last7Days = Array.from({ length: 7 }).map((_, idx) => {
      const d = new Date(Date.now() - (6 - idx) * 86400_000);
      const key = toLocalDateKey(d, tz);
      const dayStats = byDay[key];
      return {
        day: d.toLocaleDateString('en-IN', { weekday: 'short', timeZone: tz }),
        hours: Math.round(((dayStats?.totalSeconds ?? 0) / 3600) * 10) / 10,
      };
    });

    // Syllabus mastery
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

    // Tasks
    const pendingTasks = tasks
      .filter((t) => t.status === 'pending' && (!t.due_date || t.due_date <= todayKey))
      .sort((a, b) => ({ H: 0, M: 1, L: 2 }[a.priority] - { H: 0, M: 1, L: 2 }[b.priority]));
    const todayTasks = tasks.filter((t) => !t.due_date || t.due_date === todayKey);
    const todayTasksDone = todayTasks.filter((t) => t.status === 'done').length;

    // Tests
    const upcomingTests = tests
      .filter((t) => t.test_date >= todayKey && (t.is_draft || t.marks_obtained === null))
      .sort((a, b) => (a.test_date < b.test_date ? -1 : 1));
    const scoredTests = tests
      .filter((t) => !t.is_draft && t.marks_obtained !== null)
      .sort((a, b) => (a.test_date < b.test_date ? 1 : -1));
    const latestTest = scoredTests[0] ?? null;
    const latestAnalytics = latestTest ? computeTestAnalytics(latestTest, papers) : null;

    // Backlogs & Revisions
    const openBacklog = backlogs.filter((b) => b.status !== 'completed');
    const dueMistakes = mistakes.filter(
      (m) => m.status !== 'reattempted_ok' && (!m.next_review_date || m.next_review_date <= todayKey),
    );
    const dueChapters = chapters.filter((c) => {
      const p = progMap.get(c.id);
      return p && computeChapterMastery(p).derivedStatus === 'revision_due';
    });

    const practiceSummary = computePracticeAccuracy(practiceLogs);

    // Deterministic AI Insight Banner (computed from real data, never fabricated)
    let insightTitle = 'Start logging sessions to unlock personalized focus insights';
    let insightAction = 'Start a 50-minute focus block on your highest-priority chapter.';
    if (dueMistakes.length >= 3) {
      insightTitle = `${dueMistakes.length} mistakes are due for spaced reattempt today`;
      insightAction = `Review "${dueMistakes[0].chapter_name}" (${dueMistakes[0].category}) in Mistake Notebook before taking your next mock.`;
    } else if (openBacklog.length > 0) {
      const topBacklog = [...openBacklog].sort((a, b) => b.computed_priority_score - a.computed_priority_score)[0];
      insightTitle = `Top backlog priority: ${topBacklog.title} (score ${topBacklog.computed_priority_score}/100)`;
      insightAction = topBacklog.priority_factors?.explanation || 'Schedule a focused 45-60m slot to clear it.';
    } else if (latestTest && latestAnalytics && latestAnalytics.accuracyPct !== null && latestAnalytics.accuracyPct < 75) {
      insightTitle = `${latestTest.name} accuracy was ${latestAnalytics.accuracyPct}%`;
      insightAction = 'Analyze incorrect responses in Mock Tests to cut negative marking.';
    } else if (todaySec > 0) {
      insightTitle = `Logged ${formatHoursMinutes(todaySec)} today (${goalPct}% of goal)`;
      insightAction = `Maintain steady progress across ${subjectStats.slice().sort((a, b) => a.avgMastery - b.avgMastery)[0]?.subject || 'Physics'}.`;
    }

    // Countdown
    const mainDaysLeft = profile?.jee_main_date
      ? Math.max(0, Math.ceil((Date.parse(profile.jee_main_date) - Date.parse(todayKey)) / 86400_000))
      : null;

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
    <div className="space-y-6">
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
            · Target: JEE {profile?.target_year || 2028} ({profile?.target_exams?.join(' + ') || 'Main & Advanced'})
            {computed.mainDaysLeft !== null && (
              <span className="ml-2 font-mono-num font-semibold text-[var(--accent)]">
                · {computed.mainDaysLeft}d to JEE Main
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => (timer.isRunning ? navigate('/app/focus') : void start())}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--accent-hover)]"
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
            onClick={() => navigate('/app/tests?new=1')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-sm font-medium hover:border-[var(--border-strong)]"
          >
            <FileText className="h-4 w-4 text-[var(--warn)]" />
            Add Test
          </button>
        </div>
      </div>

      {/* Main KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Today's Study"
          value={formatHoursMinutes(computed.todaySec)}
          subtext={`${computed.goalPct}% of ${computed.goalHours}h goal`}
          icon={<Clock className="h-4 w-4" />}
          tone="accent"
          onClick={() => navigate('/app/focus')}
        />
        <StatCard
          label="Today's Tasks"
          value={`${computed.todayTasksDone}/${computed.todayTasksTotal}`}
          subtext={`${computed.pendingTasks.length} pending`}
          icon={<Calendar className="h-4 w-4" />}
          tone={computed.pendingTasks.length === 0 ? 'ok' : 'default'}
          onClick={() => navigate('/app/planner')}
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
          onClick={() => navigate('/app/backlog')}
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
              <h2 className="text-base font-semibold">7-Day Study Hours</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Computed from focus timer and manual session logs
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/app/analytics')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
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
                <Bar dataKey="hours" fill="var(--accent)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">Subject Mastery</h2>
            <button
              type="button"
              onClick={() => navigate('/app/syllabus')}
              className="text-xs font-medium text-[var(--accent)] hover:underline"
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

      {/* Daily Plan, Revision Due, and AI Insight */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold">Today&apos;s Priority Plan</h2>
            <button
              type="button"
              onClick={() => navigate('/app/planner')}
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Manage
            </button>
          </div>
          {computed.pendingTasks.length === 0 ? (
            <EmptyState
              icon={<Calendar className="h-5 w-5" />}
              title="No pending tasks for today"
              description="Add study blocks in the Study Planner or use quick-plan suggestions."
              action={
                <button
                  type="button"
                  onClick={() => navigate('/app/planner')}
                  className="rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white"
                >
                  Open Planner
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
            <h2 className="text-base font-semibold">Revision &amp; Reattempts Due</h2>
            <button
              type="button"
              onClick={() => navigate('/app/mistakes')}
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Mistake Notebook
            </button>
          </div>
          {computed.dueMistakes.length === 0 && computed.dueChapters.length === 0 ? (
            <EmptyState
              icon={<Flag className="h-5 w-5" />}
              title="No overdue revisions"
              description="Logged mistakes and chapters studied >14 days ago will surface here automatically."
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

        <Card className="border-blue-500/25 bg-gradient-to-br from-blue-500/10 via-[var(--bg-card)] to-cyan-500/5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--accent-cyan)]">
            <Sparkles className="h-4 w-4" />
            Preparation Insight
          </div>
          <h2 className="mt-3 text-base font-bold text-[var(--text-primary)]">{computed.insightTitle}</h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{computed.insightAction}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate('/app/ai')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Open Gemini AI Mentor
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
