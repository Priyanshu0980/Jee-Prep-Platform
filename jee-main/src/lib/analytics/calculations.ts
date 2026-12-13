import type {
  BacklogItem,
  BacklogPriorityFactors,
  ChapterProgress,
  ChapterStatus,
  MockTest,
  PracticeLog,
  SleepLog,
  StudySession,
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
