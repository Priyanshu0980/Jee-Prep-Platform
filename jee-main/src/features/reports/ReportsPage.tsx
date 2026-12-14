import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileBarChart2,
  History,
  Info,
  Loader2,
  Printer,
  Sparkles,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge, Card, EmptyState, ProgressBar } from '../../components/ui/Card';
import { MynoAiOrbitIcon } from '../../components/ui/BrandLogo';
import { useAuth } from '../../hooks/useAuth';
import { useAppStore } from '../../stores/useAppStore';
import { db } from '../../lib/offline/db';
import { mutateLocalAndEnqueue } from '../../lib/offline/syncEngine';
import { supabase } from '../../lib/supabase/client';
import {
  computeReportCardData,
  formatHoursMinutes,
  resolveReportDateRange,
} from '../../lib/analytics/calculations';
import { fetchAiCredentialStatus, requestStructuredAiReport } from '../../services/aiService';
import { generateGroqInsight } from '../../services/platformService';
import { trackProductEvent } from '../../services/analyticsTracker';
import type { ReportCard, ReportPeriodType, Subject } from '../../types/domain';
import { useQuery } from '@tanstack/react-query';

const PERIOD_TABS: Array<{ id: ReportPeriodType; label: string; desc: string }> = [
  { id: 'weekly', label: 'Weekly Report Card', desc: 'Last 7 days vs prior week' },
  { id: 'monthly', label: 'Monthly Report Card', desc: 'Calendar month to date vs prior month' },
  { id: 'overall', label: 'Overall Report Card', desc: 'Full recorded JEE 2028 timeline' },
];

export function ReportsPage() {
  const { user, profile } = useAuth();
  const { setMynoContext, openMynoWithPrompt } = useAppStore();
  const tz = profile?.timezone || 'Asia/Kolkata';

  const [periodType, setPeriodType] = useState<ReportPeriodType>('weekly');
  const [useCustomRange, setUseCustomRange] = useState(false);
  const [customStart, setCustomStart] = useState(new Date(Date.now() - 13 * 86400_000).toISOString().slice(0, 10));
  const [customEnd, setCustomEnd] = useState(new Date().toISOString().slice(0, 10));
  const [pdfMode, setPdfMode] = useState<'editorial_pdf' | 'compact_analytical_pdf'>('editorial_pdf');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [groqBusy, setGroqBusy] = useState(false);
  const [groqSummary, setGroqSummary] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  useEffect(() => {
    setMynoContext({ route: '/app/reports', pageLabel: `Reports (${periodType})` });
  }, [periodType, setMynoContext]);

  const { data: credStatus } = useQuery({
    queryKey: ['ai-credentials', user?.id],
    queryFn: fetchAiCredentialStatus,
    enabled: Boolean(user),
    retry: false,
  });

  const sessions = useLiveQuery(
    async () => (user ? db.study_sessions.where('user_id').equals(user.id).and((s) => !s.deleted_at).toArray() : []),
    [user?.id],
  );
  const practiceLogs = useLiveQuery(
    async () => (user ? db.practice_logs.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray() : []),
    [user?.id],
  );
  const tests = useLiveQuery(
    async () => (user ? db.tests.where('user_id').equals(user.id).and((t) => !t.deleted_at).toArray() : []),
    [user?.id],
  );
  const testPapers = useLiveQuery(
    async () => (user ? db.test_papers.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray() : []),
    [user?.id],
  );
  const chapters = useLiveQuery(
    async () => (user ? db.syllabus_chapters.where('user_id').equals(user.id).and((c) => !c.deleted_at).toArray() : []),
    [user?.id],
  );
  const progressList = useLiveQuery(
    async () => (user ? db.chapter_progress.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray() : []),
    [user?.id],
  );
  const backlogs = useLiveQuery(
    async () => (user ? db.backlog_items.where('user_id').equals(user.id).and((b) => !b.deleted_at).toArray() : []),
    [user?.id],
  );
  const mistakes = useLiveQuery(
    async () => (user ? db.mistakes.where('user_id').equals(user.id).and((m) => !m.deleted_at).toArray() : []),
    [user?.id],
  );
  const savedReports = useLiveQuery(
    async () =>
      user
        ? db.report_cards
            .where('user_id')
            .equals(user.id)
            .and((r) => !r.deleted_at)
            .reverse()
            .sortBy('updated_at')
        : [],
    [user?.id],
  );

  // Live deterministic calculation for the currently chosen period tab
  const liveDraft = useMemo(() => {
    const resolved = resolveReportDateRange(periodType, sessions ?? [], practiceLogs ?? [], tests ?? [], tz);
    const range = useCustomRange
      ? {
          periodStart: customStart,
          periodEnd: customEnd >= customStart ? customEnd : customStart,
          prevStart: null,
          prevEnd: null,
          title: `Custom Intelligence Report (${customStart} to ${customEnd >= customStart ? customEnd : customStart})`,
        }
      : resolved;
    const computed = computeReportCardData({
      periodType,
      periodStart: range.periodStart,
      periodEnd: range.periodEnd,
      prevStart: range.prevStart,
      prevEnd: range.prevEnd,
      dailyGoalHours: profile?.daily_study_goal_hours ?? 10,
      timeZone: tz,
      sessions: sessions ?? [],
      practiceLogs: practiceLogs ?? [],
      tests: tests ?? [],
      testPapers: testPapers ?? [],
      chapters: chapters ?? [],
      progressList: progressList ?? [],
      backlogs: backlogs ?? [],
      mistakes: mistakes ?? [],
    });
    return { range, ...computed };
  }, [backlogs, chapters, customEnd, customStart, mistakes, periodType, practiceLogs, profile?.daily_study_goal_hours, progressList, sessions, testPapers, tests, tz, useCustomRange]);

  const activeSaved = useMemo(
    () => (savedReports ?? []).find((r) => r.id === selectedReportId) ?? null,
    [savedReports, selectedReportId],
  );

  const displayed = activeSaved
    ? {
        title: activeSaved.title,
        periodType: activeSaved.period_type,
        periodStart: activeSaved.period_start,
        periodEnd: activeSaved.period_end,
        statusGrade: activeSaved.status_grade,
        measured: activeSaved.measured_summary,
        calculated: activeSaved.calculated_metrics,
        ai: activeSaved.ai_analysis,
        modelUsed: activeSaved.model_used,
        savedAt: activeSaved.updated_at,
      }
    : {
        title: liveDraft.range.title,
        periodType,
        periodStart: liveDraft.range.periodStart,
        periodEnd: liveDraft.range.periodEnd,
        statusGrade: liveDraft.statusGrade,
        measured: liveDraft.measuredSummary,
        calculated: liveDraft.calculatedMetrics,
        ai: null,
        modelUsed: null,
        savedAt: null,
      };

  const hasEnoughRecords =
    displayed.measured.totalStudySeconds > 0 ||
    displayed.measured.questionsAttempted > 0 ||
    displayed.measured.testsTakenCount > 0 ||
    displayed.measured.chaptersUpdatedCount > 0;

  const persistSnapshot = async (aiAnalysis: ReportCard['ai_analysis'], modelUsed: string | null) => {
    if (!user) return;
    const report: ReportCard = {
      id: crypto.randomUUID(),
      user_id: user.id,
      period_type: periodType,
      period_start: liveDraft.range.periodStart,
      period_end: liveDraft.range.periodEnd,
      timezone: tz,
      title: liveDraft.range.title,
      status_grade: liveDraft.statusGrade,
      measured_summary: liveDraft.measuredSummary,
      calculated_metrics: liveDraft.calculatedMetrics,
      ai_analysis: aiAnalysis,
      ai_generated: Boolean(aiAnalysis),
      model_used: modelUsed,
      version: 1,
      updated_at: new Date().toISOString(),
      deleted_at: null,
    };
    await mutateLocalAndEnqueue(
      user.id,
      'report_cards',
      report.id,
      'upsert',
      report as unknown as Record<string, unknown>,
    );
    setSelectedReportId(report.id);
    setSaveNotice('Saved snapshot to historical Report Cards.');
    setTimeout(() => setSaveNotice(null), 3000);
  };

  const handleGenerateWithMyno = async () => {
    if (!user || !hasEnoughRecords) return;
    setAiError(null);

    if (!credStatus?.configured) {
      setAiError('No personal Gemini API key saved. Add yours in Settings -> AI to generate myno AI analysis.');
      return;
    }

    setAiBusy(true);
    try {
      const modeMap = {
        weekly: 'weekly_report',
        monthly: 'monthly_report',
        overall: 'overall_report',
      } as const;

      const contextPayload = JSON.stringify({
        periodType,
        range: `${liveDraft.range.periodStart}..${liveDraft.range.periodEnd}`,
        measuredSummary: liveDraft.measuredSummary,
        calculatedMetrics: liveDraft.calculatedMetrics,
      });

      const res = await requestStructuredAiReport({
        mode: modeMap[periodType],
        contextSummary: contextPayload,
        allowedSections: ['study', 'practice', 'tests', 'syllabus', 'backlog', 'mistakes'],
        prompt: `Generate a structured ${periodType} CanonEvent JEE 2028 report card interpretation based strictly on the verified JSON metrics supplied in context.`,
      });

      await persistSnapshot(res.analysis, res.model);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate AI analysis right now.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleExportPdf = async (format: 'editorial_pdf' | 'compact_analytical_pdf') => {
    setPdfMode(format);
    if (user && supabase && navigator.onLine) {
      try {
        await supabase
          .from('pdf_report_metadata')
          .insert({
            user_id: user.id,
            report_card_id: selectedReportId,
            format,
            title: displayed.title,
            period_start: displayed.periodStart,
            period_end: displayed.periodEnd,
          });
      } catch {
        // Best-effort metadata log
      }
    }
    trackProductEvent('report_generated', { format, period: displayed.periodType });
    setTimeout(() => window.print(), 80);
  };

  const handleRunGroqInterpretation = async () => {
    setGroqBusy(true);
    setAiError(null);
    try {
      const res = await generateGroqInsight(
        periodType === 'weekly' ? 'weekly_report' : periodType === 'monthly' ? 'monthly_report' : 'overall_report',
        {
          periodStart: displayed.periodStart,
          periodEnd: displayed.periodEnd,
          studyHours: Math.round((displayed.measured.totalStudySeconds / 3600) * 10) / 10,
          goalPct: displayed.calculated.goalCompletionPct,
          questionsAttempted: displayed.measured.questionsAttempted,
          accuracyPct: displayed.calculated.practiceAccuracyPct,
          mainAvgScorePct: displayed.calculated.mainAvgScorePct,
          advAvgScorePct: displayed.calculated.advAvgScorePct,
          subjectMastery: displayed.calculated.subjectMastery,
        },
      );
      if (!res.configured) {
        setAiError('GROQ_API_KEY is not configured in Supabase Edge Function secrets yet.');
      } else {
        setGroqSummary(`${res.insight?.headline || 'Groq Analysis'}: ${res.insight?.summary || ''} ${res.insight?.recommendation || ''}`);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Groq report interpretation failed.');
    } finally {
      setGroqBusy(false);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(displayed, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `canonevent-${displayed.periodType}-report-${displayed.periodStart}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--accent-cyan)]">
            <MynoAiOrbitIcon size={18} />
            CanonEvent Intelligence
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold sm:text-3xl">myno AI Report Cards</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Deterministic performance metrics paired with evidence-based myno AI commentary ({tz}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void persistSnapshot(null, null)}
            disabled={!hasEnoughRecords}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-semibold hover:border-[var(--border-strong)] disabled:opacity-50"
          >
            <History className="h-3.5 w-3.5" />
            Save Snapshot
          </button>
          <button
            type="button"
            onClick={() => void handleGenerateWithMyno()}
            disabled={!hasEnoughRecords || aiBusy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-electric)] disabled:opacity-50"
          >
            {aiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {aiBusy ? 'Analyzing...' : 'Generate with myno AI'}
          </button>
          <button
            type="button"
            onClick={() => void handleRunGroqInterpretation()}
            disabled={!hasEnoughRecords || groqBusy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-semibold hover:border-[var(--border-strong)] disabled:opacity-50"
          >
            {groqBusy ? 'Groq...' : 'Groq Insights'}
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs font-medium"
          >
            <Download className="h-3.5 w-3.5" />
            JSON
          </button>
          <button
            type="button"
            onClick={() => void handleExportPdf('editorial_pdf')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs font-medium"
          >
            <Printer className="h-3.5 w-3.5" />
            Editorial PDF
          </button>
          <button
            type="button"
            onClick={() => void handleExportPdf('compact_analytical_pdf')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs font-medium"
          >
            <Printer className="h-3.5 w-3.5" />
            Compact PDF
          </button>
        </div>
      </div>

      {/* Period Selector Tabs + Custom Date Range Toggle */}
      <div className="grid gap-3 sm:grid-cols-4">
        {PERIOD_TABS.map((tab) => {
          const active = !useCustomRange && periodType === tab.id && !selectedReportId;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setUseCustomRange(false);
                setPeriodType(tab.id);
                setSelectedReportId(null);
                setAiError(null);
              }}
              className={`rounded-2xl border p-4 text-left transition ${
                active
                  ? 'border-[var(--accent-electric)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="font-display text-sm font-bold text-[var(--text-primary)]">{tab.label}</div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">{tab.desc}</div>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            setUseCustomRange(true);
            setSelectedReportId(null);
          }}
          className={`rounded-2xl border p-4 text-left transition ${
            useCustomRange && !selectedReportId
              ? 'border-[var(--accent-electric)] bg-[var(--accent-soft)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]'
          }`}
        >
          <div className="font-display text-sm font-bold text-[var(--text-primary)]">Custom Range</div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">Pick start &amp; end dates</div>
        </button>
      </div>

      {useCustomRange && (
        <Card className="flex flex-wrap items-center gap-4">
          <label className="text-xs">
            <span className="text-[var(--text-muted)]">From: </span>
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-1.5 text-xs"
            />
          </label>
          <label className="text-xs">
            <span className="text-[var(--text-muted)]">To: </span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-1.5 text-xs"
            />
          </label>
          <span className="text-xs text-[var(--text-muted)]">Print layout: {pdfMode === 'editorial_pdf' ? 'Premium Editorial PDF' : 'Compact Analytical PDF'}</span>
        </Card>
      )}

      {groqSummary && (
        <Card className="border-[var(--accent-cyan)]/35 bg-[var(--accent-soft)] text-xs text-[var(--text-primary)]">
          <strong className="text-[var(--accent-cyan)]">Groq Analytical Interpretation: </strong>
          {groqSummary}
        </Card>
      )}

      {saveNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4" />
          {saveNotice}
        </div>
      )}

      {aiError && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {aiError}
          </span>
        </div>
      )}

      {/* Honest Data Completeness Check */}
      {!hasEnoughRecords ? (
        <Card>
          <EmptyState
            icon={<FileBarChart2 className="h-6 w-6" />}
            title="Not enough recorded data for this report window yet"
            description="CanonEvent never fabricates scores or hours. Log study sessions, practice sets, or mock tests in this period to unlock deterministic analytics and myno AI report cards."
          />
        </Card>
      ) : (
        <div className="space-y-5">
          {/* Report Header Summary Card */}
          <Card className="border-[var(--border-strong)]">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Badge tone="accent">{displayed.periodType.toUpperCase()} REPORT CARD</Badge>
                  <Badge tone={displayed.statusGrade === 'Strong Execution' ? 'ok' : 'warn'}>
                    {displayed.statusGrade}
                  </Badge>
                </div>
                <h2 className="mt-2 font-display text-xl font-bold">{displayed.title}</h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Range: {displayed.periodStart} to {displayed.periodEnd}
                  {displayed.savedAt ? ` · Saved ${new Date(displayed.savedAt).toLocaleString()}` : ' · Live preview'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2.5">
                  <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Study Hours</p>
                  <p className="mt-1 font-mono-num text-lg font-bold text-[var(--accent-cyan)]">
                    {formatHoursMinutes(displayed.measured.totalStudySeconds)}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2.5">
                  <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Goal Rate</p>
                  <p className="mt-1 font-mono-num text-lg font-bold">{displayed.calculated.goalCompletionPct}%</p>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2.5">
                  <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Practice Acc</p>
                  <p className="mt-1 font-mono-num text-lg font-bold text-emerald-400">
                    {displayed.calculated.practiceAccuracyPct !== null
                      ? `${displayed.calculated.practiceAccuracyPct}%`
                      : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2.5">
                  <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Tests Taken</p>
                  <p className="mt-1 font-mono-num text-lg font-bold">{displayed.measured.testsTakenCount}</p>
                </div>
              </div>
            </div>

            {displayed.calculated.missingDataNotices.length > 0 && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-secondary)]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-fg)]" />
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">Partial data notice: </span>
                  {displayed.calculated.missingDataNotices.join(' ')}
                </div>
              </div>
            )}
          </Card>

          {/* Distinct Layers: Measured Data + Calculated Metrics */}
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Layer A: Measured Recorded Data */}
            <Card>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-base font-bold">1. Measured Recorded Data</h3>
                <Badge tone="neutral">Direct Logs</Badge>
              </div>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={displayed.measured.dailyStudySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="hours" fill="var(--accent-electric)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-3 text-xs">
                <div>
                  <dt className="text-[var(--text-muted)]">Active Study Days</dt>
                  <dd className="font-mono-num font-semibold">
                    {displayed.measured.activeDays} / {displayed.measured.totalDaysInRange} days
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Questions Solved</dt>
                  <dd className="font-mono-num font-semibold">
                    {displayed.measured.questionsAttempted} ({displayed.measured.questionsCorrect}✓ /{' '}
                    {displayed.measured.questionsIncorrect}✗)
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Tests Breakdown</dt>
                  <dd className="font-mono-num font-semibold">
                    {displayed.measured.mainTestsCount} Main · {displayed.measured.advTestsCount} Adv
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Mistakes & Backlogs</dt>
                  <dd className="font-mono-num font-semibold">
                    {displayed.measured.mistakesReattemptedOkCount} cleared · {displayed.measured.backlogsRemainingCount}{' '}
                    open backlogs
                  </dd>
                </div>
              </dl>
            </Card>

            {/* Layer B: Deterministic Calculated Metrics */}
            <Card>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-base font-bold">2. Deterministic Calculated Metrics</h3>
                <Badge tone="ok">Verified Formula</Badge>
              </div>

              <div className="space-y-3 text-xs">
                {(['Physics', 'Chemistry', 'Mathematics'] as Subject[]).map((sub) => {
                  const m = displayed.calculated.subjectMastery[sub];
                  const sec = displayed.measured.studySecondsBySubject[sub];
                  return (
                    <div key={sub} className="space-y-1">
                      <div className="flex justify-between">
                        <span className="font-medium text-[var(--text-primary)]">{sub}</span>
                        <span className="font-mono-num text-[var(--text-secondary)]">
                          {m}% mastery · {formatHoursMinutes(sec)}
                        </span>
                      </div>
                      <ProgressBar
                        value={m}
                        color={sub === 'Physics' ? 'var(--phys)' : sub === 'Chemistry' ? 'var(--chem)' : 'var(--math)'}
                        label={`${sub} mastery`}
                      />
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-3 text-xs">
                <div>
                  <span className="text-[var(--text-muted)]">JEE Main Avg Score</span>
                  <div className="font-mono-num font-semibold">
                    {displayed.calculated.mainAvgScorePct !== null ? `${displayed.calculated.mainAvgScorePct}%` : '—'}
                  </div>
                </div>
                <div>
                  <span className="text-[var(--text-muted)]">JEE Advanced Avg Score</span>
                  <div className="font-mono-num font-semibold">
                    {displayed.calculated.advAvgScorePct !== null ? `${displayed.calculated.advAvgScorePct}%` : '—'}
                  </div>
                </div>
                <div>
                  <span className="text-[var(--text-muted)]">Daily Study Avg</span>
                  <div className="font-mono-num font-semibold">
                    {displayed.calculated.dailyAverageHours}h/day
                    {displayed.calculated.previousPeriodStudyHoursDelta !== null && (
                      <span className="ml-1 text-[var(--accent-cyan)]">
                        ({displayed.calculated.previousPeriodStudyHoursDelta >= 0 ? '+' : ''}
                        {displayed.calculated.previousPeriodStudyHoursDelta}h vs prior)
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <span className="text-[var(--text-muted)]">Weakest Chapters</span>
                  <div className="truncate font-medium text-amber-300">
                    {displayed.calculated.weakestChapters.length
                      ? displayed.calculated.weakestChapters.map((w) => w.name).join(', ')
                      : 'None flagged <60%'}
                  </div>
                </div>
              </div>
            </Card>
          </div>

          {/* Layer C: myno AI Interpretation */}
          <Card className="border-[var(--accent-electric)]/30 bg-gradient-to-br from-[rgba(52,120,246,0.10)] via-[var(--bg-card)] to-[rgba(112,216,255,0.04)]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MynoAiOrbitIcon size={20} />
                <h3 className="font-display text-base font-bold">3. myno AI Interpretation & Action Plan</h3>
              </div>
              <Badge tone="accent">
                {displayed.ai ? `AI Commentary · ${displayed.modelUsed || 'Gemini'}` : 'Not Generated Yet'}
              </Badge>
            </div>

            {displayed.ai ? (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-3 text-sm">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">Best Achievement</p>
                    <p className="mt-1 text-[var(--text-secondary)]">{displayed.ai.bestAchievement}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                      Most Important Issue
                    </p>
                    <p className="mt-1 text-[var(--text-secondary)]">{displayed.ai.mostImportantIssue}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-cyan)]">
                      Consistency Assessment
                    </p>
                    <p className="mt-1 text-[var(--text-secondary)]">{displayed.ai.consistencyAssessment}</p>
                  </div>
                </div>

                <div className="space-y-3 text-sm">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                      Actionable Recommendations
                    </p>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-[var(--text-secondary)]">
                      {displayed.ai.recommendations.map((rec, i) => (
                        <li key={i}>{rec}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                      Next Period Priorities
                    </p>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-[var(--text-secondary)]">
                      {displayed.ai.nextPeriodPriorities.map((pr, i) => (
                        <li key={i}>{pr}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4 py-2">
                <p className="max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)]">
                  Click &ldquo;Generate with myno AI&rdquo; to pass the verified deterministic metrics above to your
                  connected Gemini model and save an AI commentary card alongside these numbers.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    openMynoWithPrompt(
                      periodType === 'weekly'
                        ? 'weekly_report'
                        : periodType === 'monthly'
                          ? 'monthly_report'
                          : 'overall_report',
                      `Summarize my ${periodType} metrics and highlight the highest-leverage next steps.`,
                    )
                  }
                  className="text-xs font-semibold text-[var(--accent-cyan)] hover:underline"
                >
                  Or discuss interactively in myno AI
                </button>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Historical Saved Report Cards */}
      {(savedReports ?? []).length > 0 && (
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-base font-bold">Saved Report Card History</h3>
            {selectedReportId && (
              <button
                type="button"
                onClick={() => setSelectedReportId(null)}
                className="text-xs font-medium text-[var(--accent-fg)] hover:underline"
              >
                Return to Live View
              </button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(savedReports ?? []).map((rep) => (
              <button
                key={rep.id}
                type="button"
                onClick={() => {
                  setPeriodType(rep.period_type);
                  setSelectedReportId(rep.id);
                }}
                className={`rounded-xl border p-3.5 text-left transition ${
                  selectedReportId === rep.id
                    ? 'border-[var(--accent-electric)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="accent">{rep.period_type}</Badge>
                  <span className="font-mono-num text-[10px] text-[var(--text-muted)]">
                    {rep.period_start} → {rep.period_end}
                  </span>
                </div>
                <div className="mt-2 truncate text-xs font-semibold text-[var(--text-primary)]">{rep.title}</div>
                <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  {rep.status_grade} · {rep.ai_generated ? 'Includes myno AI' : 'Metrics snapshot'}
                </div>
              </button>
            ))}
          </div>
        </Card>
      )}
    </motion.div>
  );
}
