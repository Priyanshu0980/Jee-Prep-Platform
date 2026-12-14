import { describe, expect, it } from 'vitest';
import {
  aggregateStudyHoursByDay,
  computeBacklogPriority,
  computeChapterMastery,
  computeFivePillarMastery,
  computePracticeAccuracy,
  computeReportCardData,
  computeSleepDurationMinutes,
  computeTestAnalytics,
  resolveReportDateRange,
} from './calculations';
import type { MockTest, PracticeLog, StudySession, SyllabusChapter, TestPaper } from '../../types/domain';

describe('computeChapterMastery', () => {
  it('never marks a chapter mastered from theory checkboxes alone', () => {
    const res = computeChapterMastery({
      theory_done: true,
      lectures_done: true,
      notes_done: true,
      examples_done: true,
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
      weakness_level: 'none',
      last_studied_at: new Date().toISOString(),
    });
    expect(res.score).toBe(25);
    expect(res.derivedStatus).toBe('theory_completed');
  });

  it('marks chapter completed when foundations, practice, revisions, and tests are high', () => {
    const res = computeChapterMastery({
      theory_done: true,
      lectures_done: true,
      notes_done: true,
      examples_done: true,
      practice_done: true,
      dpp_done: true,
      pyq_done: true,
      main_practice_done: true,
      adv_practice_done: true,
      rev1_done: true,
      rev2_done: true,
      rev3_done: true,
      chapter_tests_done: 4,
      chapter_tests_total: 4,
      accuracy_pct: 90,
      weakness_level: 'none',
      last_studied_at: new Date().toISOString(),
    });
    expect(res.score).toBeGreaterThanOrEqual(95);
    expect(res.derivedStatus).toBe('completed');
  });

  it('flags revision_due when studied > 14 days ago and revisions incomplete', () => {
    const oldDate = new Date(Date.now() - 20 * 86400_000).toISOString();
    const res = computeChapterMastery({
      theory_done: true,
      lectures_done: true,
      notes_done: false,
      examples_done: false,
      practice_done: true,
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
      weakness_level: 'none',
      last_studied_at: oldDate,
    });
    expect(res.derivedStatus).toBe('revision_due');
  });
});

describe('computeTestAnalytics', () => {
  it('computes combined JEE Advanced Paper 1 + Paper 2 totals, accuracy, and attempt rate accurately', () => {
    const test: MockTest = {
      id: 't1',
      user_id: 'u1',
      name: 'QAFT-01',
      source: 'Quizrr',
      exam_type: 'JEE Advanced',
      test_scope: 'Full Syllabus',
      test_date: '2026-12-10',
      duration_minutes: 360,
      max_marks: 360,
      marks_obtained: null,
      is_draft: false,
      is_combined_advanced: true,
      marking_scheme: { correct: 3, incorrect: 1, partial: 0, schemeLabel: '+3/-1' },
      user_rank: null,
      user_percentile: null,
      observations: '',
      version: 1,
      updated_at: '2026-12-10T12:00:00Z',
      deleted_at: null,
    };

    const papers: TestPaper[] = [
      {
        id: 'p1',
        user_id: 'u1',
        test_id: 't1',
        paper_number: 1,
        max_marks: 180,
        marks_obtained: 102,
        duration_minutes: 180,
        subject_results: {
          Physics: { correct: 12, incorrect: 2, unattempted: 4, marks: 34, time_minutes: 60 },
          Chemistry: { correct: 14, incorrect: 2, unattempted: 2, marks: 40, time_minutes: 55 },
          Mathematics: { correct: 10, incorrect: 2, unattempted: 6, marks: 28, time_minutes: 65 },
        },
        chapter_results: [],
        question_type_results: [],
        version: 1,
        updated_at: '2026-12-10T12:00:00Z',
        deleted_at: null,
      },
      {
        id: 'p2',
        user_id: 'u1',
        test_id: 't1',
        paper_number: 2,
        max_marks: 180,
        marks_obtained: 96,
        duration_minutes: 180,
        subject_results: {
          Physics: { correct: 11, incorrect: 3, unattempted: 4, marks: 30, time_minutes: 60 },
          Chemistry: { correct: 13, incorrect: 3, unattempted: 2, marks: 36, time_minutes: 55 },
          Mathematics: { correct: 11, incorrect: 3, unattempted: 4, marks: 30, time_minutes: 65 },
        },
        chapter_results: [],
        question_type_results: [],
        version: 1,
        updated_at: '2026-12-10T12:00:00Z',
        deleted_at: null,
      },
    ];

    const res = computeTestAnalytics(test, papers);
    expect(res.totalMarksObtained).toBe(198);
    expect(res.totalMaxMarks).toBe(360);
    expect(res.percentage).toBe(55);
    expect(res.correct).toBe(71);
    expect(res.incorrect).toBe(15);
    expect(res.unattempted).toBe(22);
    expect(res.totalQuestions).toBe(108);
    expect(res.accuracyPct).toBe(82.6);
    expect(res.attemptRatePct).toBe(79.6);
    expect(res.totalTimeMinutes).toBe(360);
  });
});

describe('computeBacklogPriority', () => {
  it('ranks overdue high-weightage prerequisite backlog higher with clear explanation', () => {
    const ch: SyllabusChapter = {
      id: 'c1',
      user_id: 'u1',
      subject: 'Physics',
      name: 'Laws of Motion',
      unit_name: 'Mechanics',
      syllabus_version: 'NTA-JEE-2025-v1',
      is_main: true,
      is_advanced: true,
      weightage_tier: 'high',
      topics: [],
      sort_order: 1,
      version: 1,
      updated_at: '2026-12-01T00:00:00Z',
      deleted_at: null,
    };

    const res = computeBacklogPriority(
      {
        subject: 'Physics',
        chapter_name: 'Laws of Motion',
        estimated_minutes: 45,
        target_date: '2026-12-05',
        kind: 'DPP',
      },
      ch,
      undefined,
      45,
      '2026-12-13',
    );

    expect(res.score).toBeGreaterThanOrEqual(80);
    expect(res.factors.explanation).toContain('high JEE weightage');
    expect(res.factors.explanation).toContain('overdue');
  });
});

describe('practice, sleep & study aggregation', () => {
  it('computes practice accuracy accurately', () => {
    const logs: PracticeLog[] = [
      {
        id: '1',
        user_id: 'u1',
        subject: 'Physics',
        chapter_name: 'Kinematics',
        topic_name: '',
        practice_date: '2026-12-12',
        source: 'PYQ',
        relevance: 'JEE Main',
        difficulty: 'Medium',
        attempted: 40,
        correct: 30,
        incorrect: 10,
        unattempted: 0,
        time_spent_minutes: 60,
        notes: '',
        version: 1,
        updated_at: '2026-12-12T10:00:00Z',
        deleted_at: null,
      },
    ];
    expect(computePracticeAccuracy(logs)).toEqual({
      attempted: 40,
      correct: 30,
      incorrect: 10,
      accuracyPct: 75,
    });
  });

  it('handles overnight sleep duration calculation across midnight', () => {
    expect(computeSleepDurationMinutes('23:30', '06:30')).toBe(420);
    expect(computeSleepDurationMinutes('01:00', '07:15')).toBe(375);
  });

  it('aggregates study sessions by local date key ignoring tombstones', () => {
    const sessions: StudySession[] = [
      {
        id: 's1',
        user_id: 'u1',
        subject: 'Physics',
        chapter_id: null,
        chapter_name: 'Optics',
        study_type: 'Study',
        mode: 'stopwatch',
        started_at: '2026-12-13T05:00:00.000Z',
        ended_at: '2026-12-13T06:00:00.000Z',
        duration_seconds: 3600,
        notes: '',
        is_manual: false,
        client_op_id: 'op1',
        version: 1,
        updated_at: '2026-12-13T06:00:00.000Z',
        deleted_at: null,
      },
      {
        id: 's2',
        user_id: 'u1',
        subject: 'Physics',
        chapter_id: null,
        chapter_name: 'Deleted',
        study_type: 'Study',
        mode: 'stopwatch',
        started_at: '2026-12-13T07:00:00.000Z',
        ended_at: '2026-12-13T08:00:00.000Z',
        duration_seconds: 1800,
        notes: '',
        is_manual: false,
        client_op_id: 'op2',
        version: 1,
        updated_at: '2026-12-13T08:00:00.000Z',
        deleted_at: '2026-12-13T09:00:00.000Z',
      },
    ];
    const map = aggregateStudyHoursByDay(sessions, 'Asia/Kolkata');
    expect(map['2026-12-13']?.totalSeconds).toBe(3600);
  });

  it('deterministically computes Weekly Report Card metrics and flags missing sections cleanly', () => {
    const sessions: StudySession[] = [
      {
        id: 's1',
        user_id: 'u1',
        subject: 'Physics',
        chapter_id: null,
        chapter_name: 'Rotational Motion',
        study_type: 'Study',
        mode: 'stopwatch',
        started_at: '2026-12-12T06:00:00.000Z',
        ended_at: '2026-12-12T09:00:00.000Z',
        duration_seconds: 10800,
        notes: '',
        is_manual: false,
        client_op_id: null,
        version: 1,
        updated_at: '2026-12-12T09:00:00.000Z',
        deleted_at: null,
      },
    ];
    const range = resolveReportDateRange('weekly', sessions, [], [], 'Asia/Kolkata', new Date('2026-12-14T12:00:00Z'));
    expect(range.periodStart).toBe('2026-12-08');
    expect(range.periodEnd).toBe('2026-12-14');

    const report = computeReportCardData({
      periodType: 'weekly',
      periodStart: range.periodStart,
      periodEnd: range.periodEnd,
      prevStart: range.prevStart,
      prevEnd: range.prevEnd,
      dailyGoalHours: 10,
      timeZone: 'Asia/Kolkata',
      sessions,
      practiceLogs: [],
      tests: [],
      testPapers: [],
      chapters: [],
      progressList: [],
      backlogs: [],
      mistakes: [],
    });

    expect(report.measuredSummary.totalStudySeconds).toBe(10800);
    expect(report.measuredSummary.activeDays).toBe(1);
    expect(report.calculatedMetrics.practiceAccuracyPct).toBeNull();
    expect(report.calculatedMetrics.missingDataNotices.length).toBeGreaterThanOrEqual(2);
  });

  it('distinguishes unknown test performance (null) and separates Main vs Advanced mastery', () => {
    const res = computeFivePillarMastery(
      {
        theory_done: true,
        lectures_done: true,
        notes_done: false,
        examples_done: false,
        practice_done: true,
        main_practice_done: true,
        adv_practice_done: false,
        main_pyq_done: true,
        adv_pyq_done: false,
      },
      { isMain: true, isAdvanced: true },
    );
    expect(res.testPerfPct).toBeNull();
    expect(res.mainMastery).toBeGreaterThan(res.advMastery!);
  });
});
