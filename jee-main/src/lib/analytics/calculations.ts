import type {
  BacklogItem,
  BacklogPriorityFactors,
  ChapterProgress,
  ChapterStatus,
  MistakeEntry,
  MockTest,
  PracticeLog,
  ReportCardCalculatedMetrics,
  ReportCardMeasuredSummary,
  ReportPeriodType,
  SleepLog,
  StudySession,
  Subject,
  SyllabusChapter,
  TestPaper,
} from '../../types/domain';

export interface MasteryWeights {
  foundations: number; // theory, lectures, notes, examples
  practice: number; // practice, dpp, pyq, main_practice, adv_practice
  revisions: number; // rev1, rev2, rev3
  testingAndAccuracy: number; // chapter_tests + accuracy_pct
}

export const DEFAULT_MASTERY_WEIGHTS: MasteryWeights = {
  foundations: 25,
  practice: 35,
  revisions: 20,
  testingAndAccuracy: 20,
};

export interface MasteryBreakdown {
  score: number;
  foundationsPct: number;
  practicePct: number;
  revisionsPct: number;
  testingPct: number;
  derivedStatus: ChapterStatus;
}

/**
 * Transparent chapter mastery calculation:
 * A chapter is NEVER considered mastered from theory checkboxes alone.
 * Weights default to: Foundations (25%) + Practice (35%) + Revisions (20%) + Testing & Accuracy (20%).
 */
export function computeChapterMastery(
  p: Pick<
    ChapterProgress,
    | 'theory_done'
    | 'lectures_done'
    | 'notes_done'
    | 'examples_done'
    | 'practice_done'
    | 'dpp_done'
    | 'pyq_done'
    | 'main_practice_done'
    | 'adv_practice_done'
    | 'rev1_done'
    | 'rev2_done'
    | 'rev3_done'
    | 'chapter_tests_done'
    | 'chapter_tests_total'
    | 'accuracy_pct'
    | 'weakness_level'
    | 'last_studied_at'
  >,
  weights: MasteryWeights = DEFAULT_MASTERY_WEIGHTS,
  nowMs: number = Date.now(),
): MasteryBreakdown {
  const foundationsDone = [p.theory_done, p.lectures_done, p.notes_done, p.examples_done].filter(Boolean).length;
  const foundationsPct = (foundationsDone / 4) * 100;

  const practiceDone = [
    p.practice_done,
    p.dpp_done,
    p.pyq_done,
    p.main_practice_done,
    p.adv_practice_done,
  ].filter(Boolean).length;
  const practicePct = (practiceDone / 5) * 100;

  const revDone = [p.rev1_done, p.rev2_done, p.rev3_done].filter(Boolean).length;
  const revisionsPct = (revDone / 3) * 100;

  const testRatio = p.chapter_tests_total > 0 ? Math.min(1, p.chapter_tests_done / p.chapter_tests_total) : 0;
  const accRatio = p.accuracy_pct !== null && p.accuracy_pct !== undefined ? Math.max(0, Math.min(1, p.accuracy_pct / 100)) : testRatio;
  const testingPct = ((testRatio * 0.5 + accRatio * 0.5) * 100);

  const totalW = weights.foundations + weights.practice + weights.revisions + weights.testingAndAccuracy || 100;
  const weighted =
    (foundationsPct * weights.foundations +
      practicePct * weights.practice +
      revisionsPct * weights.revisions +
      testingPct * weights.testingAndAccuracy) /
    totalW;

  const score = Math.round(Math.max(0, Math.min(100, weighted)));

  // Determine transparent derived status
  let derivedStatus: ChapterStatus = 'not_started';
  const daysSinceStudy = p.last_studied_at ? (nowMs - Date.parse(p.last_studied_at)) / 86400_000 : null;

  if (foundationsDone === 0 && practiceDone === 0 && revDone === 0 && p.chapter_tests_done === 0) {
    derivedStatus = 'not_started';
  } else if (p.weakness_level === 'high' || (p.accuracy_pct !== null && p.accuracy_pct < 50 && p.chapter_tests_done > 0)) {
    derivedStatus = 'needs_improvement';
  } else if (score >= 85 && revDone >= 2 && practiceDone >= 3) {
    derivedStatus = 'completed';
  } else if (daysSinceStudy !== null && daysSinceStudy >= 14 && revDone < 3 && (foundationsDone > 0 || practiceDone > 0)) {
    derivedStatus = 'revision_due';
  } else if (practiceDone > 0) {
    derivedStatus = 'practice_in_progress';
  } else if (foundationsDone === 4) {
    derivedStatus = 'theory_completed';
  } else {
    derivedStatus = 'in_progress';
  }

  return {
    score,
    foundationsPct: Math.round(foundationsPct),
    practicePct: Math.round(practicePct),
    revisionsPct: Math.round(revisionsPct),
    testingPct: Math.round(testingPct),
    derivedStatus,
  };
}

export interface FivePillarBreakdown {
  combinedScore: number;
  mainMastery: number | null;
  advMastery: number | null;
  theoryPct: number | null;
  practicePct: number | null;
  pyqPct: number | null;
  revisionPct: number | null;
  testPerfPct: number | null;
  weightsVersion: string;
}

/**
 * Computes CanonEvent 5-component mastery (Theory, Practice, PYQs, Revision, Test Performance)
 * distinguishing unknown (`null`) from explicit zero progress, and separating Main vs Advanced mastery.
 */
export function computeFivePillarMastery(
  p: Partial<ChapterProgress>,
  opts: { isMain?: boolean; isAdvanced?: boolean } = { isMain: true, isAdvanced: true },
): FivePillarBreakdown {
  const foundationsDone = [p.theory_done, p.lectures_done, p.notes_done, p.examples_done].filter(Boolean).length;
  const theoryPct =
    p.theory_pct !== undefined && p.theory_pct !== null
      ? p.theory_pct
      : foundationsDone > 0
        ? Math.round((foundationsDone / 4) * 100)
        : null;

  const practiceDone = [p.practice_done, p.dpp_done, p.main_practice_done, p.adv_practice_done].filter(Boolean).length;
  const practicePct =
    p.practice_pct !== undefined && p.practice_pct !== null
      ? p.practice_pct
      : practiceDone > 0
        ? Math.round((practiceDone / 4) * 100)
        : null;

  const pyqDone = [p.pyq_done, p.main_pyq_done, p.adv_pyq_done].filter(Boolean).length;
  const pyqPct =
    p.pyq_pct !== undefined && p.pyq_pct !== null
      ? p.pyq_pct
      : pyqDone > 0
        ? Math.round((pyqDone / 3) * 100)
        : p.pyq_done
          ? 100
          : null;

  const revDone = [p.rev1_done, p.rev2_done, p.rev3_done].filter(Boolean).length;
  const revisionPct =
    p.revision_pct !== undefined && p.revision_pct !== null
      ? p.revision_pct
      : revDone > 0
        ? Math.round((revDone / 3) * 100)
        : null;

  const testPerfPct =
    p.test_perf_pct !== undefined && p.test_perf_pct !== null
      ? p.test_perf_pct
      : p.accuracy_pct !== null && p.accuracy_pct !== undefined
        ? Math.round(p.accuracy_pct)
        : (p.chapter_tests_done ?? 0) > 0 && (p.chapter_tests_total ?? 0) > 0
          ? Math.round(Math.min(100, ((p.chapter_tests_done ?? 0) / (p.chapter_tests_total ?? 1)) * 100))
          : null;

  const combinedScore = Math.round(
    (theoryPct ?? 0) * 0.2 +
      (practicePct ?? 0) * 0.25 +
      (pyqPct ?? 0) * 0.2 +
      (revisionPct ?? 0) * 0.15 +
      (testPerfPct ?? 0) * 0.2,
  );

  const mainMastery =
    opts.isMain === false
      ? null
      : Math.round(
          (theoryPct ?? 0) * 0.25 +
            (p.main_practice_done ? 100 : practicePct ?? 0) * 0.3 +
            (p.main_pyq_done || p.pyq_done ? 100 : pyqPct ?? 0) * 0.25 +
            (revisionPct ?? 0) * 0.2,
        );

  const advMastery =
    opts.isAdvanced === false
      ? null
      : Math.round(
          (theoryPct ?? 0) * 0.2 +
            (p.adv_practice_done ? 100 : practicePct ?? 0) * 0.3 +
            (p.adv_pyq_done || p.pyq_done ? 100 : pyqPct ?? 0) * 0.3 +
            (testPerfPct ?? 0) * 0.2,
        );

  return {
    combinedScore,
    mainMastery,
    advMastery,
    theoryPct,
    practicePct,
    pyqPct,
    revisionPct,
    testPerfPct,
    weightsVersion: p.mastery_weights_version || 'ce-weights-v1',
  };
}

export interface ComputedTestAnalytics {
  totalMarksObtained: number | null;
  totalMaxMarks: number;
  percentage: number | null;
  correct: number;
  incorrect: number;
  unattempted: number;
  totalQuestions: number;
  accuracyPct: number | null;
  attemptRatePct: number | null;
  totalTimeMinutes: number;
  subjectBreakdown: Array<{
    subject: 'Physics' | 'Chemistry' | 'Mathematics';
    marks: number | null;
    correct: number;
    incorrect: number;
    unattempted: number;
    accuracyPct: number | null;
    timeMinutes: number;
  }>;
}

/**
 * Deterministic test analytics from test + papers.
 * Never fabricates ranks or percentiles.
 * Properly aggregates Paper 1 + Paper 2 for JEE Advanced without distorting marking schemes.
 */
export function computeTestAnalytics(test: MockTest, papers: TestPaper[]): ComputedTestAnalytics {
  const activePapers = papers.filter((p) => p.test_id === test.id && !p.deleted_at);

  if (activePapers.length === 0) {
    const pct =
      test.marks_obtained !== null && test.max_marks > 0
        ? Math.round((test.marks_obtained / test.max_marks) * 1000) / 10
        : null;
    return {
      totalMarksObtained: test.marks_obtained,
      totalMaxMarks: test.max_marks,
      percentage: pct,
      correct: 0,
      incorrect: 0,
      unattempted: 0,
      totalQuestions: 0,
      accuracyPct: null,
      attemptRatePct: null,
      totalTimeMinutes: test.duration_minutes,
      subjectBreakdown: [],
    };
  }

  const subjects: Array<'Physics' | 'Chemistry' | 'Mathematics'> = ['Physics', 'Chemistry', 'Mathematics'];
  const subAgg: Record<
    'Physics' | 'Chemistry' | 'Mathematics',
    { marks: number | null; correct: number; incorrect: number; unattempted: number; timeMinutes: number }
  > = {
    Physics: { marks: null, correct: 0, incorrect: 0, unattempted: 0, timeMinutes: 0 },
    Chemistry: { marks: null, correct: 0, incorrect: 0, unattempted: 0, timeMinutes: 0 },
    Mathematics: { marks: null, correct: 0, incorrect: 0, unattempted: 0, timeMinutes: 0 },
  };

  let totalMax = 0;
  let totalObtained = 0;
  let hasAnyObtained = false;

  for (const paper of activePapers) {
    totalMax += paper.max_marks;
    if (paper.marks_obtained !== null) {
      totalObtained += paper.marks_obtained;
      hasAnyObtained = true;
    }
    for (const sub of subjects) {
      const entry = paper.subject_results?.[sub];
      if (!entry) continue;
      subAgg[sub].correct += entry.correct || 0;
      subAgg[sub].incorrect += entry.incorrect || 0;
      subAgg[sub].unattempted += entry.unattempted || 0;
      subAgg[sub].timeMinutes += entry.time_minutes || 0;
      if (entry.marks !== null && entry.marks !== undefined) {
        subAgg[sub].marks = (subAgg[sub].marks ?? 0) + entry.marks;
      }
    }
  }

  let correct = 0;
  let incorrect = 0;
  let unattempted = 0;
  let totalTimeMinutes = 0;

  const subjectBreakdown = subjects.map((subject) => {
    const s = subAgg[subject];
    correct += s.correct;
    incorrect += s.incorrect;
    unattempted += s.unattempted;
    totalTimeMinutes += s.timeMinutes;
    const attempted = s.correct + s.incorrect;
    return {
      subject,
      marks: s.marks,
      correct: s.correct,
      incorrect: s.incorrect,
      unattempted: s.unattempted,
      accuracyPct: attempted > 0 ? Math.round((s.correct / attempted) * 1000) / 10 : null,
      timeMinutes: s.timeMinutes,
    };
  });

  const finalObtained = hasAnyObtained ? totalObtained : test.marks_obtained;
  const finalMax = activePapers.length > 0 ? totalMax : test.max_marks;
  const attempted = correct + incorrect;
  const totalQuestions = attempted + unattempted;

  return {
    totalMarksObtained: finalObtained,
    totalMaxMarks: finalMax,
    percentage:
      finalObtained !== null && finalMax > 0 ? Math.round((finalObtained / finalMax) * 1000) / 10 : null,
    correct,
    incorrect,
    unattempted,
    totalQuestions,
    accuracyPct: attempted > 0 ? Math.round((correct / attempted) * 1000) / 10 : null,
    attemptRatePct: totalQuestions > 0 ? Math.round((attempted / totalQuestions) * 1000) / 10 : null,
    totalTimeMinutes,
    subjectBreakdown,
  };
}

/**
 * Explainable deterministic backlog priority score (0..100).
 * Never silently overwritten by AI; every factor is returned for transparency.
 */
export function computeBacklogPriority(
  item: Pick<BacklogItem, 'subject' | 'chapter_name' | 'estimated_minutes' | 'target_date' | 'kind'>,
  chapter?: SyllabusChapter,
  progress?: ChapterProgress,
  practiceAccuracy?: number | null,
  todayIso: string = new Date().toISOString().slice(0, 10),
): { score: number; factors: BacklogPriorityFactors } {
  const examRelevance = chapter?.weightage_tier === 'high' ? 25 : chapter?.weightage_tier === 'medium' ? 16 : 9;

  // Foundational chapters carry higher prerequisite impact
  const prerequisiteMap: Record<string, number> = {
    'Kinematics': 15,
    'Laws of Motion': 15,
    'Work, Energy and Power': 15,
    'Some Basic Concepts in Chemistry': 15,
    'Chemical Bonding & Molecular Structure': 15,
    'General Organic Chemistry & Isomerism': 15,
    'Sets, Relations and Functions': 15,
    'Limits, Continuity and Differentiability': 15,
    'Quadratic Equations': 14,
  };
  const prerequisiteImpact = prerequisiteMap[item.chapter_name] ?? (item.kind === 'Test Analysis' ? 14 : 8);

  let overdueScore = 5;
  if (item.target_date) {
    const diffDays = Math.round(
      (Date.parse(todayIso) - Date.parse(item.target_date)) / 86400_000,
    );
    if (diffDays > 0) overdueScore = Math.min(25, 10 + diffDays * 2);
    else if (diffDays >= -2) overdueScore = 12;
  }

  const conf = progress?.confidence ?? 3;
  const confidenceGap = Math.round(((5 - conf) / 4) * 15);

  const testWeakness =
    practiceAccuracy !== null && practiceAccuracy !== undefined
      ? practiceAccuracy < 50
        ? 12
        : practiceAccuracy < 70
          ? 7
          : 2
      : 4;

  // Quick wins (<60m) get a slight effort-fit boost so actionable items clear quickly
  const effortFit = item.estimated_minutes <= 60 ? 8 : item.estimated_minutes <= 120 ? 5 : 2;

  const raw = examRelevance + prerequisiteImpact + overdueScore + confidenceGap + testWeakness + effortFit;
  const score = Math.round(Math.max(0, Math.min(100, raw)));

  const reasons: string[] = [];
  if (examRelevance >= 25) reasons.push('high JEE weightage');
  if (overdueScore >= 14) reasons.push('overdue / urgent target date');
  if (confidenceGap >= 10) reasons.push('low chapter confidence');
  if (testWeakness >= 10) reasons.push('low practice accuracy');
  if (prerequisiteImpact >= 14) reasons.push('key prerequisite topic');
  if (effortFit >= 8) reasons.push('quick win (≤60m)');

  return {
    score,
    factors: {
      examRelevance,
      prerequisiteImpact,
      overdueScore,
      confidenceGap,
      testWeakness,
      effortFit,
      explanation: reasons.length ? `Driven by ${reasons.join(', ')}.` : 'Standard preparation priority.',
    },
  };
}

export function computePracticeAccuracy(logs: PracticeLog[], subject?: string): {
  attempted: number;
  correct: number;
  incorrect: number;
  accuracyPct: number;
} {
  const filtered = logs.filter((l) => !l.deleted_at && (!subject || l.subject === subject));
  const attempted = filtered.reduce((acc, l) => acc + l.attempted, 0);
  const correct = filtered.reduce((acc, l) => acc + l.correct, 0);
  const incorrect = filtered.reduce((acc, l) => acc + l.incorrect, 0);
  const effectiveAttempted = correct + incorrect > 0 ? correct + incorrect : attempted;
  return {
    attempted,
    correct,
    incorrect,
    accuracyPct: effectiveAttempted > 0 ? Math.round((correct / effectiveAttempted) * 1000) / 10 : 0,
  };
}

export function formatDurationHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatHoursMinutes(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  if (h === 0) return `${m}m`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function toLocalDateKey(isoOrDate: string | Date, timeZone = 'Asia/Kolkata'): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export function computeSleepDurationMinutes(bedtime: string, wakeTime: string): number {
  const [bh, bm] = bedtime.split(':').map(Number);
  const [wh, wm] = wakeTime.split(':').map(Number);
  if ([bh, bm, wh, wm].some((n) => Number.isNaN(n))) return 0;
  let diff = wh * 60 + wm - (bh * 60 + bm);
  if (diff <= 0) diff += 1440;
  return diff;
}

export function summarizeSleepPatterns(logs: SleepLog[]): {
  avgHours7d: number | null;
  loggedCount7d: number;
} {
  const active = logs.filter((l) => !l.deleted_at).sort((a, b) => (a.sleep_date < b.sleep_date ? 1 : -1));
  const recent = active.slice(0, 7);
  if (!recent.length) return { avgHours7d: null, loggedCount7d: 0 };
  const totalMin = recent.reduce((sum, l) => sum + l.duration_minutes, 0);
  return {
    avgHours7d: Math.round((totalMin / recent.length / 60) * 10) / 10,
    loggedCount7d: recent.length,
  };
}

export function aggregateStudyHoursByDay(
  sessions: StudySession[],
  timeZone = 'Asia/Kolkata',
): Record<string, { totalSeconds: number; bySubject: Record<string, number> }> {
  const map: Record<string, { totalSeconds: number; bySubject: Record<string, number> }> = {};
  for (const s of sessions) {
    if (s.deleted_at) continue;
    const key = toLocalDateKey(s.started_at, timeZone);
    if (!key) continue;
    if (!map[key]) map[key] = { totalSeconds: 0, bySubject: {} };
    map[key].totalSeconds += s.duration_seconds;
    map[key].bySubject[s.subject] = (map[key].bySubject[s.subject] || 0) + s.duration_seconds;
  }
  return map;
}

function enumerateDateKeys(startDate: string, endDate: string): string[] {
  const keys: string[] = [];
  const cursor = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  if (Number.isNaN(cursor.getTime()) || Number.isNaN(end.getTime()) || cursor > end) return keys;
  let guard = 0;
  while (cursor <= end && guard < 1200) {
    keys.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard++;
  }
  return keys;
}

export function resolveReportDateRange(
  periodType: ReportPeriodType,
  sessions: StudySession[],
  practiceLogs: PracticeLog[],
  tests: MockTest[],
  timeZone = 'Asia/Kolkata',
  referenceDate: Date = new Date(),
): { periodStart: string; periodEnd: string; prevStart: string | null; prevEnd: string | null; title: string } {
  const todayKey = toLocalDateKey(referenceDate, timeZone) || referenceDate.toISOString().slice(0, 10);

  if (periodType === 'weekly') {
    const endDt = new Date(`${todayKey}T00:00:00Z`);
    const startDt = new Date(endDt);
    startDt.setUTCDate(startDt.getUTCDate() - 6);
    const prevEndDt = new Date(startDt);
    prevEndDt.setUTCDate(prevEndDt.getUTCDate() - 1);
    const prevStartDt = new Date(prevEndDt);
    prevStartDt.setUTCDate(prevStartDt.getUTCDate() - 6);
    const periodStart = startDt.toISOString().slice(0, 10);
    return {
      periodStart,
      periodEnd: todayKey,
      prevStart: prevStartDt.toISOString().slice(0, 10),
      prevEnd: prevEndDt.toISOString().slice(0, 10),
      title: `Weekly Report (${periodStart} to ${todayKey})`,
    };
  }

  if (periodType === 'monthly') {
    const [yr, mo] = todayKey.split('-').map(Number);
    const periodStart = `${yr}-${String(mo).padStart(2, '0')}-01`;
    const prevDate = new Date(Date.UTC(yr, mo - 2, 1));
    const prevYr = prevDate.getUTCFullYear();
    const prevMo = prevDate.getUTCMonth() + 1;
    const prevStart = `${prevYr}-${String(prevMo).padStart(2, '0')}-01`;
    const prevLastDay = new Date(Date.UTC(yr, mo - 1, 0)).toISOString().slice(0, 10);
    const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
      new Date(`${periodStart}T00:00:00Z`),
    );
    return {
      periodStart,
      periodEnd: todayKey,
      prevStart,
      prevEnd: prevLastDay,
      title: `Monthly Report — ${monthLabel}`,
    };
  }

  // Overall: earliest recorded activity date through today
  const candidateDates: string[] = [];
  sessions.forEach((s) => !s.deleted_at && candidateDates.push(toLocalDateKey(s.started_at, timeZone)));
  practiceLogs.forEach((p) => !p.deleted_at && candidateDates.push(p.practice_date));
  tests.forEach((t) => !t.deleted_at && candidateDates.push(t.test_date));
  const validDates = candidateDates.filter(Boolean).sort();
  const earliest = validDates[0] || todayKey;

  return {
    periodStart: earliest,
    periodEnd: todayKey,
    prevStart: null,
    prevEnd: null,
    title: `Overall JEE 2028 Report (${earliest} to ${todayKey})`,
  };
}

/**
 * Deterministically computes Measured Data and Calculated Metrics for Weekly,
 * Monthly, or Overall CanonEvent Report Cards. Never delegates math to AI.
 */
export function computeReportCardData(params: {
  periodType: ReportPeriodType;
  periodStart: string;
  periodEnd: string;
  prevStart: string | null;
  prevEnd: string | null;
  dailyGoalHours: number;
  timeZone?: string;
  sessions: StudySession[];
  practiceLogs: PracticeLog[];
  tests: MockTest[];
  testPapers: TestPaper[];
  chapters: SyllabusChapter[];
  progressList: ChapterProgress[];
  backlogs: BacklogItem[];
  mistakes: MistakeEntry[];
}): {
  measuredSummary: ReportCardMeasuredSummary;
  calculatedMetrics: ReportCardCalculatedMetrics;
  statusGrade: string;
} {
  const tz = params.timeZone || 'Asia/Kolkata';
  const inRange = (d: string) => d >= params.periodStart && d <= params.periodEnd;
  const inPrevRange = (d: string) => Boolean(params.prevStart && params.prevEnd && d >= params.prevStart && d <= params.prevEnd);

  // 1. Study sessions
  const rangeSessions = params.sessions.filter((s) => !s.deleted_at && inRange(toLocalDateKey(s.started_at, tz)));
  const prevSessions = params.sessions.filter((s) => !s.deleted_at && inPrevRange(toLocalDateKey(s.started_at, tz)));

  const studySecondsBySubject: Record<Subject, number> = { Physics: 0, Chemistry: 0, Mathematics: 0 };
  const dailyMap: Record<string, number> = {};
  let totalStudySeconds = 0;

  for (const s of rangeSessions) {
    totalStudySeconds += s.duration_seconds;
    if (s.subject === 'Physics' || s.subject === 'Chemistry' || s.subject === 'Mathematics') {
      studySecondsBySubject[s.subject] += s.duration_seconds;
    }
    const dayKey = toLocalDateKey(s.started_at, tz);
    if (dayKey) dailyMap[dayKey] = (dailyMap[dayKey] || 0) + s.duration_seconds;
  }

  const allDays = enumerateDateKeys(params.periodStart, params.periodEnd);
  const totalDaysInRange = Math.max(1, allDays.length);
  const seriesDays = allDays.slice(-31);
  const dailyStudySeries = seriesDays.map((date) => ({
    date,
    hours: Math.round(((dailyMap[date] || 0) / 3600) * 100) / 100,
  }));
  const activeDays = Object.values(dailyMap).filter((sec) => sec >= 600).length;
  const dailyAverageHours = Math.round((totalStudySeconds / 3600 / totalDaysInRange) * 10) / 10;
  const targetTotalHours = Math.max(1, params.dailyGoalHours * totalDaysInRange);
  const goalCompletionPct = Math.min(150, Math.round((totalStudySeconds / 3600 / targetTotalHours) * 100));

  const prevStudySeconds = prevSessions.reduce((acc, s) => acc + s.duration_seconds, 0);
  const previousPeriodStudyHoursDelta =
    params.prevStart && prevSessions.length > 0
      ? Math.round(((totalStudySeconds - prevStudySeconds) / 3600) * 10) / 10
      : null;

  // 2. Practice logs
  const rangePractice = params.practiceLogs.filter((p) => !p.deleted_at && inRange(p.practice_date));
  const prevPractice = params.practiceLogs.filter((p) => !p.deleted_at && inPrevRange(p.practice_date));
  const questionsAttempted = rangePractice.reduce((acc, p) => acc + p.attempted, 0);
  const questionsCorrect = rangePractice.reduce((acc, p) => acc + p.correct, 0);
  const questionsIncorrect = rangePractice.reduce((acc, p) => acc + p.incorrect, 0);
  const practiceAccStats = computePracticeAccuracy(rangePractice);
  const prevPracticeStats = computePracticeAccuracy(prevPractice);
  const practiceAccuracyPct = questionsAttempted > 0 ? practiceAccStats.accuracyPct : null;
  const previousPeriodAccuracyDelta =
    params.prevStart && prevPractice.length > 0 && practiceAccuracyPct !== null
      ? Math.round((practiceAccuracyPct - prevPracticeStats.accuracyPct) * 10) / 10
      : null;
  const chaptersPracticed = Array.from(new Set(rangePractice.map((p) => p.chapter_name).filter(Boolean)));

  // 3. Mock Tests (strictly separated Main vs Advanced)
  const rangeTests = params.tests.filter((t) => !t.deleted_at && !t.is_draft && inRange(t.test_date));
  const prevTests = params.tests.filter((t) => !t.deleted_at && !t.is_draft && inPrevRange(t.test_date));

  const calcExamPct = (items: MockTest[], exam: 'JEE Main' | 'JEE Advanced'): number | null => {
    const pcts = items
      .filter((t) => t.exam_type === exam)
      .map((t) => computeTestAnalytics(t, params.testPapers).percentage)
      .filter((p): p is number => p !== null);
    if (!pcts.length) return null;
    return Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10;
  };

  const mainAvgScorePct = calcExamPct(rangeTests, 'JEE Main');
  const advAvgScorePct = calcExamPct(rangeTests, 'JEE Advanced');
  const prevMainAvg = calcExamPct(prevTests, 'JEE Main');
  const previousPeriodMainScoreDelta =
    mainAvgScorePct !== null && prevMainAvg !== null ? Math.round((mainAvgScorePct - prevMainAvg) * 10) / 10 : null;

  // 4. Syllabus & Revisions
  const activeChapters = params.chapters.filter((c) => !c.deleted_at);
  const progressByChapter = new Map(params.progressList.filter((p) => !p.deleted_at).map((p) => [p.chapter_id, p]));
  const subjectTotals: Record<Subject, number[]> = { Physics: [], Chemistry: [], Mathematics: [] };
  const chapterScores: Array<{ subject: Subject; name: string; mastery: number }> = [];
  let chaptersUpdatedCount = 0;
  let revisionsCompletedCount = 0;

  for (const ch of activeChapters) {
    const prog = progressByChapter.get(ch.id);
    const mastery = prog ? computeChapterMastery(prog).score : 0;
    subjectTotals[ch.subject].push(mastery);
    chapterScores.push({ subject: ch.subject, name: ch.name, mastery });
    if (prog && prog.last_studied_at && inRange(toLocalDateKey(prog.last_studied_at, tz))) {
      chaptersUpdatedCount++;
      revisionsCompletedCount += [prog.rev1_done, prog.rev2_done, prog.rev3_done].filter(Boolean).length;
    }
  }

  const avg = (arr: number[]) => (arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : 0);
  const subjectMastery: Record<Subject, number> = {
    Physics: avg(subjectTotals.Physics),
    Chemistry: avg(subjectTotals.Chemistry),
    Mathematics: avg(subjectTotals.Mathematics),
  };
  const overallSyllabusMasteryPct = avg(chapterScores.map((c) => c.mastery));
  const weakestChapters = chapterScores
    .filter((c) => c.mastery > 0 && c.mastery < 60)
    .sort((a, b) => a.mastery - b.mastery)
    .slice(0, 5);
  const mostImprovedAreas = chapterScores
    .filter((c) => c.mastery >= 70)
    .sort((a, b) => b.mastery - a.mastery)
    .slice(0, 4)
    .map((c) => `${c.subject}: ${c.name} (${c.mastery}%)`);

  // 5. Backlogs & Mistakes
  const activeBacklogs = params.backlogs.filter((b) => !b.deleted_at);
  const backlogsCompletedCount = activeBacklogs.filter(
    (b) => b.status === 'completed' && inRange(toLocalDateKey(b.updated_at, tz)),
  ).length;
  const backlogsRemainingCount = activeBacklogs.filter((b) => b.status !== 'completed').length;

  const activeMistakes = params.mistakes.filter((m) => !m.deleted_at);
  const rangeMistakes = activeMistakes.filter((m) => inRange(toLocalDateKey(m.updated_at, tz)));
  const mistakesReviewedCount = rangeMistakes.filter((m) => m.status === 'reviewed').length;
  const mistakesReattemptedOkCount = rangeMistakes.filter((m) => m.status === 'reattempted_ok').length;
  const mistakesReattemptedFailCount = rangeMistakes.filter((m) => m.status === 'reattempted_fail').length;

  // 6. Data completeness notices (never fabricate when missing!)
  const missingDataNotices: string[] = [];
  if (rangeSessions.length === 0) missingDataNotices.push('No focus study sessions recorded in this date range.');
  if (rangePractice.length === 0) missingDataNotices.push('No question practice logs recorded in this date range.');
  if (rangeTests.length === 0) missingDataNotices.push('No completed mock tests recorded in this date range.');

  // Honest deterministic status band
  let statusGrade = 'Needs Data';
  if (rangeSessions.length > 0 || rangePractice.length > 0 || rangeTests.length > 0) {
    if (goalCompletionPct >= 80 && (practiceAccuracyPct === null || practiceAccuracyPct >= 72)) {
      statusGrade = 'Strong Execution';
    } else if (goalCompletionPct >= 50) {
      statusGrade = 'Steady Progress';
    } else {
      statusGrade = 'Needs Momentum';
    }
  }

  return {
    measuredSummary: {
      totalStudySeconds,
      studySecondsBySubject,
      dailyStudySeries,
      activeDays,
      totalDaysInRange,
      questionsAttempted,
      questionsCorrect,
      questionsIncorrect,
      chaptersPracticed,
      testsTakenCount: rangeTests.length,
      mainTestsCount: rangeTests.filter((t) => t.exam_type === 'JEE Main').length,
      advTestsCount: rangeTests.filter((t) => t.exam_type === 'JEE Advanced').length,
      chaptersUpdatedCount,
      revisionsCompletedCount,
      backlogsCompletedCount,
      backlogsRemainingCount,
      mistakesReviewedCount,
      mistakesReattemptedOkCount,
      mistakesReattemptedFailCount,
    },
    calculatedMetrics: {
      dailyAverageHours,
      goalCompletionPct,
      practiceAccuracyPct,
      mainAvgScorePct,
      advAvgScorePct,
      overallSyllabusMasteryPct,
      subjectMastery,
      weakestChapters,
      mostImprovedAreas,
      previousPeriodStudyHoursDelta,
      previousPeriodAccuracyDelta,
      previousPeriodMainScoreDelta,
      missingDataNotices,
    },
    statusGrade,
  };
}
