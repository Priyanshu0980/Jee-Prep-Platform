import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Moon, Plus } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, StatCard } from '../../components/ui/Card';
import { useAuth } from '../../hooks/useAuth';
import { db } from '../../lib/offline/db';
import { mutateLocalAndEnqueue } from '../../lib/offline/syncEngine';
import {
  aggregateStudyHoursByDay,
  computeChapterMastery,
  computePracticeAccuracy,
  computeSleepDurationMinutes,
  formatHoursMinutes,
  summarizeSleepPatterns,
  toLocalDateKey,
} from '../../lib/analytics/calculations';
import type { SleepLog, Subject } from '../../types/domain';

const SUBJECTS: Subject[] = ['Physics', 'Chemistry', 'Mathematics'];

export function AnalyticsPage() {
  const { user, profile } = useAuth();
  const tz = profile?.timezone || 'Asia/Kolkata';
  const todayKey = toLocalDateKey(new Date(), tz);
  const dailyGoal = profile?.daily_study_goal_hours ?? 10;

  const [selectedDay, setSelectedDay] = useState(todayKey);
  const [sleepDate, setSleepDate] = useState(todayKey);
  const [bedtime, setBedtime] = useState('23:15');
  const [wakeTime, setWakeTime] = useState('06:45');
  const [sleepNote, setSleepNote] = useState('');

  const sessions = useLiveQuery(
    async () =>
      user ? db.study_sessions.where('user_id').equals(user.id).and((s) => !s.deleted_at).toArray() : [],
    [user?.id],
  );
  const practiceLogs = useLiveQuery(
    async () =>
      user ? db.practice_logs.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray() : [],
    [user?.id],
  );
  const tasks = useLiveQuery(
    async () => (user ? db.tasks.where('user_id').equals(user.id).and((t) => !t.deleted_at).toArray() : []),
    [user?.id],
  );
  const chapters = useLiveQuery(
    async () =>
      user ? db.syllabus_chapters.where('user_id').equals(user.id).and((c) => !c.deleted_at).toArray() : [],
    [user?.id],
  );
  const progressRows = useLiveQuery(
    async () =>
      user ? db.chapter_progress.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray() : [],
    [user?.id],
  );
  const sleepLogs = useLiveQuery(
    async () =>
      user ? db.sleep_logs.where('user_id').equals(user.id).and((l) => !l.deleted_at).toArray() : [],
    [user?.id],
  );

  const byDay = useMemo(() => aggregateStudyHoursByDay(sessions ?? [], tz), [sessions, tz]);

  // 182-day (26 weeks) GitHub-inspired contribution grid
  const heatmapDays = useMemo(() => {
    return Array.from({ length: 182 }).map((_, idx) => {
      const d = new Date(Date.now() - (181 - idx) * 86400_000);
      const key = toLocalDateKey(d, tz);
      const sec = byDay[key]?.totalSeconds ?? 0;
      const hrs = sec / 3600;
      const pracQs = (practiceLogs ?? [])
        .filter((p) => p.practice_date === key)
        .reduce((a, p) => a + p.attempted, 0);
      const doneTasks = (tasks ?? []).filter((t) => t.last_completed_date === key).length;
      const ratio = dailyGoal > 0 ? hrs / dailyGoal : 0;
      const level = sec === 0 && pracQs === 0 ? 0 : ratio >= 0.9 ? 4 : ratio >= 0.6 ? 3 : ratio >= 0.3 ? 2 : 1;
      return { key, sec, hrs, pracQs, doneTasks, level };
    });
  }, [byDay, dailyGoal, practiceLogs, tasks, tz]);

  const selectedDayInfo = heatmapDays.find((d) => d.key === selectedDay) ?? {
    key: selectedDay,
    sec: byDay[selectedDay]?.totalSeconds ?? 0,
    hrs: (byDay[selectedDay]?.totalSeconds ?? 0) / 3600,
    pracQs: (practiceLogs ?? []).filter((p) => p.practice_date === selectedDay).reduce((a, p) => a + p.attempted, 0),
    doneTasks: (tasks ?? []).filter((t) => t.last_completed_date === selectedDay).length,
  };

  const subjectHoursData = useMemo(() => {
    const totals: Record<string, number> = { Physics: 0, Chemistry: 0, Mathematics: 0 };
    for (const s of sessions ?? []) {
      if (totals[s.subject] !== undefined) totals[s.subject] += s.duration_seconds / 3600;
    }
    return SUBJECTS.map((sub) => ({
      subject: sub,
      hours: Math.round(totals[sub] * 10) / 10,
      accuracy: computePracticeAccuracy(practiceLogs ?? [], sub).accuracyPct,
    }));
  }, [practiceLogs, sessions]);

  const readiness = useMemo(() => {
    const progMap = new Map((progressRows ?? []).map((p) => [p.chapter_id, p]));
    const mainCh = (chapters ?? []).filter((c) => c.is_main);
    const advCh = (chapters ?? []).filter((c) => c.is_advanced);
    const avgOf = (arr: typeof mainCh) =>
      arr.length
        ? Math.round(
            arr.reduce((a, c) => a + (progMap.get(c.id) ? computeChapterMastery(progMap.get(c.id)!).score : 0), 0) /
              arr.length,
          )
        : 0;
    return { mainPct: avgOf(mainCh), advPct: avgOf(advCh) };
  }, [chapters, progressRows]);

  const sleepSummary = useMemo(() => summarizeSleepPatterns(sleepLogs ?? []), [sleepLogs]);

  const handleLogSleep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const durationMin = computeSleepDurationMinutes(bedtime, wakeTime);
    const existing = (sleepLogs ?? []).find((l) => l.sleep_date === sleepDate);
    const id = existing?.id || crypto.randomUUID();
    const row: SleepLog = {
      id,
      user_id: user.id,
      sleep_date: sleepDate,
      bedtime,
      wake_time: wakeTime,
      duration_minutes: durationMin,
      quality_note: sleepNote.trim(),
      version: existing ? existing.version : 1,
      updated_at: new Date().toISOString(),
      deleted_at: null,
    };
    await mutateLocalAndEnqueue(user.id, 'sleep_logs', id, 'upsert', row as unknown as Record<string, unknown>);
    setSleepNote('');
  };

  const totalHoursAllTime = Math.round(((sessions ?? []).reduce((a, s) => a + s.duration_seconds, 0) / 3600) * 10) / 10;
  const activeDaysCount = Object.values(byDay).filter((d) => d.totalSeconds >= 60).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Analytics &amp; Consistency</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Deterministic study, syllabus readiness, and practice analytics.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="All-Time Study" value={`${totalHoursAllTime}h`} subtext={`${activeDaysCount} active study days`} tone="accent" />
        <StatCard label="JEE Main Readiness" value={`${readiness.mainPct}%`} subtext="Weighted syllabus mastery" tone="ok" />
        <StatCard label="JEE Adv Readiness" value={`${readiness.advPct}%`} subtext="Weighted syllabus mastery" />
        <StatCard
          label="7-Day Avg Sleep"
          value={sleepSummary.avgHours7d !== null ? `${sleepSummary.avgHours7d}h` : '—'}
          subtext={sleepSummary.loggedCount7d ? `${sleepSummary.loggedCount7d} nights logged` : 'Optional tracker'}
        />
      </div>

      {/* GitHub-Inspired Contribution Heatmap */}
      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Consistency Heatmap (26 Weeks)</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Click any date to inspect study time, questions practiced, and tasks completed.
            </p>
          </div>
          <span className="font-mono-num text-xs text-[var(--accent-cyan)]">
            {selectedDayInfo.key}: {formatHoursMinutes(selectedDayInfo.sec)} · {selectedDayInfo.pracQs} Qs ·{' '}
            {selectedDayInfo.doneTasks} tasks
          </span>
        </div>

        <div className="grid grid-cols-13 gap-1.5 sm:grid-cols-26">
          {heatmapDays.map((d) => {
            const bg =
              d.level === 0
                ? 'bg-[var(--bg-subtle)]'
                : d.level === 1
                  ? 'bg-blue-900/50'
                  : d.level === 2
                    ? 'bg-blue-700/70'
                    : d.level === 3
                      ? 'bg-blue-500/85'
                      : 'bg-cyan-400';
            return (
              <button
                key={d.key}
                type="button"
                onClick={() => setSelectedDay(d.key)}
                title={`${d.key}: ${d.hrs.toFixed(1)}h · ${d.pracQs} Qs`}
                aria-label={`${d.key}: ${d.hrs.toFixed(1)} hours`}
                className={`aspect-square rounded-[4px] transition ${bg} ${
                  selectedDay === d.key ? 'ring-2 ring-[var(--text-primary)]' : ''
                }`}
              />
            );
          })}
        </div>
      </Card>

      {/* Subject Study Hours */}
      <Card>
        <h2 className="mb-3 text-base font-semibold">Study Hours by Subject</h2>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={subjectHoursData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
              <XAxis dataKey="subject" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="hours" name="Hours" fill="var(--accent)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Optional Sleep & Recovery Tracker (hideable in Settings, non-medical) */}
      {profile?.sleep_module_enabled !== false && (
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Moon className="h-4 w-4 text-[var(--accent-cyan)]" />
              <h2 className="text-base font-semibold">Sleep &amp; Routine Log (Optional)</h2>
            </div>
            <span className="text-xs text-[var(--text-muted)]">
              Simple routine log for personal awareness — not a medical tool. Hide anytime in Settings.
            </span>
          </div>

          <form onSubmit={handleLogSleep} className="grid gap-3 sm:grid-cols-5">
            <input
              type="date"
              value={sleepDate}
              onChange={(e) => setSleepDate(e.target.value)}
              aria-label="Sleep date"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <input
              type="time"
              value={bedtime}
              onChange={(e) => setBedtime(e.target.value)}
              aria-label="Bedtime"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <input
              type="time"
              value={wakeTime}
              onChange={(e) => setWakeTime(e.target.value)}
              aria-label="Wake time"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <input
              value={sleepNote}
              onChange={(e) => setSleepNote(e.target.value)}
              placeholder="Routine note (optional)"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Log Sleep
            </button>
          </form>

          {(sleepLogs ?? []).length > 0 && (
            <div className="mt-4 divide-y divide-[var(--border-subtle)]">
              {[...(sleepLogs ?? [])]
                .sort((a, b) => (a.sleep_date < b.sleep_date ? 1 : -1))
                .slice(0, 7)
                .map((l) => (
                  <div key={l.id} className="flex items-center justify-between py-2 text-xs">
                    <span>
                      {l.sleep_date} · {l.bedtime} → {l.wake_time}
                      {l.quality_note ? ` · ${l.quality_note}` : ''}
                    </span>
                    <span className="font-mono-num font-semibold">
                      {(l.duration_minutes / 60).toFixed(1)}h
                    </span>
                  </div>
                ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
