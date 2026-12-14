export type Subject = 'Physics' | 'Chemistry' | 'Mathematics';
export type ChemistryDivision = 'General' | 'Physical' | 'Organic' | 'Inorganic';
export type ThemeMode = 'dark' | 'light' | 'system' | 'amoled';
export type AccentTheme = 'electric-blue' | 'cyan' | 'indigo';
export type DensityMode = 'compact' | 'comfortable';
export type ExamType = 'JEE Main' | 'JEE Advanced';
export type StudyType = 'Study' | 'Practice' | 'PYQs' | 'Revision' | 'Test' | 'Analysis';
export type TimerMode = 'stopwatch' | 'pomodoro' | 'custom' | 'manual';
export type PriorityLevel = 'H' | 'M' | 'L';

export type ChapterStatus =
  | 'not_started'
  | 'in_progress'
  | 'theory_completed'
  | 'practice_in_progress'
  | 'revision_due'
  | 'completed'
  | 'needs_improvement';

export type WeaknessLevel = 'none' | 'low' | 'medium' | 'high';

export interface UserProfile {
  id: string;
  display_name: string;
  target_year: number;
  target_exams: ExamType[];
  prep_type: 'Dropper' | 'Class 12' | 'Class 11' | 'Other';
  timezone: string;
  daily_study_goal_hours: number;
  coaching_name: string;
  target_main_score: number | null;
  target_adv_score: number | null;
  jee_main_date: string;
  jee_adv_date: string;
  onboarding_completed: boolean;
  sleep_module_enabled: boolean;
  sleep_goal_hours: number;
  theme: ThemeMode;
  accent: AccentTheme;
  density: DensityMode;
  version: number;
  updated_at: string;
}

export interface SyllabusChapter {
  id: string;
  user_id: string;
  subject: Subject;
  division?: ChemistryDivision;
  name: string;
  unit_name: string;
  syllabus_version: string;
  is_main: boolean;
  is_advanced: boolean;
  weightage_tier: 'high' | 'medium' | 'low';
  topics: string[];
  sort_order: number;
  version: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface ChapterProgress {
  id: string;
  user_id: string;
  chapter_id: string;
  theory_done: boolean;
  lectures_done: boolean;
  notes_done: boolean;
  examples_done: boolean;
  practice_done: boolean;
  dpp_done: boolean;
  pyq_done: boolean;
  main_practice_done: boolean;
  adv_practice_done: boolean;
  main_pyq_done?: boolean;
  adv_pyq_done?: boolean;
  rev1_done: boolean;
  rev2_done: boolean;
  rev3_done: boolean;
  theory_pct?: number | null;
  practice_pct?: number | null;
  pyq_pct?: number | null;
  revision_pct?: number | null;
  test_perf_pct?: number | null;
  main_mastery_score?: number | null;
  adv_mastery_score?: number | null;
  mastery_weights_version?: string;
  chapter_tests_done: number;
  chapter_tests_total: number;
  accuracy_pct: number | null;
  confidence: number; // 1..5
  weakness_level: WeaknessLevel;
  priority: 'low' | 'medium' | 'high';
  status: ChapterStatus;
  topic_progress: Record<string, boolean>;
  last_studied_at: string | null;
  mastery_score: number;
  version: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface ChapterProgressHistory {
  id: string;
  user_id: string;
  chapter_id: string;
  source: 'manual' | 'study_session' | 'practice_log' | 'mock_test' | 'revision' | 'myno_ai';
  reason: string;
  previous_score: number | null;
  new_score: number | null;
  created_at: string;
}

export interface BreakRecord {
  id: string;
  user_id: string;
  session_id: string | null;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  kind: 'break' | 'inactivity_excluded' | 'rest_day';
  notes: string;
  version: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface AiMemoryItem {
  id: string;
  user_id: string;
  category: 'goal' | 'strength' | 'weakness' | 'routine' | 'preference' | 'decision';
  content: string;
  source: 'user' | 'myno_inferred';
  version: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface AiActionLogItem {
  id: string;
  user_id: string;
  action_type: string;
  target_table: string;
  target_record_id: string;
  summary: string;
  previous_snapshot: Record<string, unknown> | null;
  new_snapshot: Record<string, unknown> | null;
  status: 'executed' | 'undone' | 'failed' | 'pending_confirmation';
  undone_at: string | null;
  created_at: string;
}

export interface StudySession {
  id: string;
  user_id: string;
  subject: string;
  chapter_id: string | null;
  chapter_name: string;
  study_type: StudyType;
  mode: TimerMode;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  notes: string;
  is_manual: boolean;
  client_op_id: string | null;
  version: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface DailyNote {
  id: string;
  user_id: string;
  note_date: string;
  content: string;
  goal_hours_override: number | null;
  is_break_day: boolean;
  version: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface StudyTask {
  id: string;
  user_id: string;
  title: string;
  subject: string;
  chapter_name: string;
  priority: PriorityLevel;
  status: 'pending' | 'done';
  due_date: string | null;
  scheduled_start: string | null;
  estimated_minutes: number;
  actual_minutes: number | null;
  is_recurring: boolean;
  recurrence_rule: 'daily' | 'weekdays' | 'weekly' | null;
  last_completed_date: string | null;
  notes: string;
  sort_order: number;
  source: string;
  version: number;
  updated_at: string;
  deleted_at: string | null;
}

export type TestSource = 'Quizrr' | 'Offline Coaching' | 'Other Test Series' | 'Custom';
export type TestScope = 'Full Syllabus' | 'Part Test' | 'Chapter Test';

export interface MarkingScheme {
  correct: number;
  incorrect: number;
  partial: number;
  schemeLabel: string;
}

export interface SubjectResultEntry {
  correct: number;
  incorrect: number;
  unattempted: number;
  marks: number | null;
  time_minutes: number;
  total_questions?: number;
}

export interface ChapterResultEntry {
  subject: Subject;
  chapter_name: string;
  correct: number;
  incorrect: number;
  unattempted: number;
  marks: number | null;
}

export interface QuestionTypeResultEntry {
  question_type: 'Single Choice' | 'Multiple Correct' | 'Numerical / Integer' | 'Matrix Match' | 'Comprehension';
  correct: number;
  incorrect: number;
  unattempted: number;
  marks: number | null;
}

export interface TestPaper {
  id: string;
  user_id: string;
  test_id: string;
  paper_number: 1 | 2;
  max_marks: number;
  marks_obtained: number | null;
  duration_minutes: number;
  subject_results: Partial<Record<Subject, SubjectResultEntry>>;
  chapter_results: ChapterResultEntry[];
  question_type_results: QuestionTypeResultEntry[];
  version: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface MockTest {
  id: string;
  user_id: string;
  name: string;
  source: TestSource;
  exam_type: ExamType;
  test_scope: TestScope;
  test_date: string;
  duration_minutes: number;
  max_marks: number;
  marks_obtained: number | null;
  is_draft: boolean;
  is_combined_advanced: boolean;
  marking_scheme: MarkingScheme;
  user_rank: number | null;
  user_percentile: number | null;
  observations: string;
  version: number;
  updated_at: string;
  deleted_at: string | null;
}

export type PracticeSource =
  | 'Marks App'
  | 'Coaching'
  | 'Books'
  | 'DPP'
  | 'PYQ'
  | 'Coaching Sheet'
  | 'Module'
  | 'Self-Practice'
  | 'Online'
  | 'Custom';

export interface PracticeLog {
  id: string;
  user_id: string;
  subject: Subject;
  chapter_name: string;
  topic_name: string;
  practice_date: string;
  source: PracticeSource;
  relevance: 'JEE Main' | 'JEE Advanced' | 'Both';
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Mixed';
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  time_spent_minutes: number;
  notes: string;
  version: number;
  updated_at: string;
  deleted_at: string | null;
}

export type MistakeCategory =
  | 'Conceptual'
  | 'Calculation'
  | 'Formula'
  | 'Misinterpretation'
  | 'Question-Reading'
  | 'Time-Management'
  | 'Memory/Revision'
  | 'Other';

export type MistakeStatus =
  | 'needs_review'
  | 'reviewed'
  | 'reattempted_ok'
  | 'reattempted_fail';

export interface MistakeEntry {
  id: string;
  user_id: string;
  question_ref: string;
  subject: Subject;
  chapter_name: string;
  source: string;
  category: MistakeCategory;
  mistake_explanation: string;
  correct_approach: string;
  key_concept: string;
  attachment_path: string | null;
  status: MistakeStatus;
  next_review_date: string | null;
  review_count: number;
  last_reviewed_at: string | null;
  version: number;
  updated_at: string;
  deleted_at: string | null;
}

export type BacklogKind =
  | 'Chapter'
  | 'Topic'
  | 'Lecture'
  | 'DPP'
  | 'Practice'
  | 'Revision'
  | 'Test Analysis';

export interface BacklogPriorityFactors {
  examRelevance: number;
  prerequisiteImpact: number;
  overdueScore: number;
  confidenceGap: number;
  testWeakness: number;
  effortFit: number;
  explanation: string;
}

export interface BacklogItem {
  id: string;
  user_id: string;
  title: string;
  kind: BacklogKind;
  subject: Subject | 'General';
  chapter_name: string;
  estimated_minutes: number;
  target_date: string | null;
  manual_priority: PriorityLevel | null;
  computed_priority_score: number;
  priority_factors: BacklogPriorityFactors;
  status: 'open' | 'in_progress' | 'completed';
  notes: string;
  version: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface SleepLog {
  id: string;
  user_id: string;
  sleep_date: string;
  bedtime: string;
  wake_time: string;
  duration_minutes: number;
  quality_note: string;
  version: number;
  updated_at: string;
  deleted_at: string | null;
}

export type AiMode =
  | 'mentor'
  | 'test_analyst'
  | 'planner'
  | 'doubt'
  | 'weekly_report'
  | 'monthly_report'
  | 'overall_report'
  | 'action_parse'
  | 'test_import_extract';

export type ReportPeriodType = 'weekly' | 'monthly' | 'overall';

export interface ReportCardMeasuredSummary {
  totalStudySeconds: number;
  studySecondsBySubject: Record<Subject, number>;
  dailyStudySeries: Array<{ date: string; hours: number }>;
  activeDays: number;
  totalDaysInRange: number;
  questionsAttempted: number;
  questionsCorrect: number;
  questionsIncorrect: number;
  chaptersPracticed: string[];
  testsTakenCount: number;
  mainTestsCount: number;
  advTestsCount: number;
  chaptersUpdatedCount: number;
  revisionsCompletedCount: number;
  backlogsCompletedCount: number;
  backlogsRemainingCount: number;
  mistakesReviewedCount: number;
  mistakesReattemptedOkCount: number;
  mistakesReattemptedFailCount: number;
}

export interface ReportCardCalculatedMetrics {
  dailyAverageHours: number;
  goalCompletionPct: number;
  practiceAccuracyPct: number | null;
  mainAvgScorePct: number | null;
  advAvgScorePct: number | null;
  overallSyllabusMasteryPct: number;
  subjectMastery: Record<Subject, number>;
  weakestChapters: Array<{ subject: Subject; name: string; mastery: number }>;
  mostImprovedAreas: string[];
  previousPeriodStudyHoursDelta: number | null;
  previousPeriodAccuracyDelta: number | null;
  previousPeriodMainScoreDelta: number | null;
  missingDataNotices: string[];
}

export interface ReportCardAiAnalysis {
  bestAchievement: string;
  strongestSubject: string;
  weakestSubject: string;
  weakestChapters: string[];
  mostImportantIssue: string;
  consistencyAssessment: string;
  recommendations: string[];
  nextPeriodPriorities: string[];
}

export interface ReportCard {
  id: string;
  user_id: string;
  period_type: ReportPeriodType;
  period_start: string;
  period_end: string;
  timezone: string;
  title: string;
  status_grade: string;
  measured_summary: ReportCardMeasuredSummary;
  calculated_metrics: ReportCardCalculatedMetrics;
  ai_analysis: ReportCardAiAnalysis | null;
  ai_generated: boolean;
  model_used: string | null;
  version: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface RevisionSchedule {
  id: string;
  user_id: string;
  entity_type: 'chapter' | 'mistake' | 'topic';
  entity_id: string;
  subject: Subject;
  title: string;
  due_date: string;
  interval_days: number;
  repetition_count: number;
  status: 'due' | 'completed' | 'skipped' | 'rescheduled';
  notes: string;
  version: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface AiConversation {
  id: string;
  user_id: string;
  title: string;
  active_mode: AiMode;
  page_context: string;
  version: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface AiMessage {
  id: string;
  user_id: string;
  conversation_id: string;
  role: 'user' | 'model';
  mode: AiMode;
  content: string;
  model: string | null;
  context_snapshot?: Record<string, unknown>;
  created_at: string;
}

export interface MynoPageContext {
  route: string;
  pageLabel: string;
  selectedSubject?: string;
  selectedChapter?: string;
  selectedTestName?: string;
  detailHint?: string;
}

export interface AiAllowedContext {
  study: boolean;
  syllabus: boolean;
  tests: boolean;
  practice: boolean;
  mistakes: boolean;
  backlog: boolean;
  planner: boolean;
}

export interface AiCredentialStatus {
  configured: boolean;
  credential: {
    key_hint: string;
    selected_model: string;
    is_valid: boolean;
    last_validated_at: string | null;
    last_error: string | null;
    allowed_context: AiAllowedContext;
    updated_at: string;
  } | null;
  recentUsage: Array<{
    id: string;
    mode: AiMode;
    model: string;
    prompt_tokens: number;
    output_tokens: number;
    status: string;
    created_at: string;
  }>;
  supportedModels: string[];
}

export interface CalendarConnectionStatus {
  providerConfigured: boolean;
  connected: boolean;
  connection: {
    google_email: string;
    selected_calendar_id: string;
    selected_calendar_name: string;
    sync_study_blocks: boolean;
    sync_tests: boolean;
    sync_revisions: boolean;
    sync_deadlines: boolean;
    last_synced_at: string | null;
    sync_status: string;
    last_error: string | null;
  } | null;
}

export type SyncEntityTable =
  | 'profiles'
  | 'syllabus_chapters'
  | 'chapter_progress'
  | 'study_sessions'
  | 'break_records'
  | 'daily_notes'
  | 'tasks'
  | 'tests'
  | 'test_papers'
  | 'practice_logs'
  | 'mistakes'
  | 'backlog_items'
  | 'sleep_logs'
  | 'revision_schedules'
  | 'report_cards'
  | 'ai_memories';

export interface OutboxOperation {
  op_id: string;
  user_id: string;
  table: SyncEntityTable;
  record_id: string;
  operation: 'upsert' | 'delete';
  payload: Record<string, unknown>;
  client_timestamp: string;
  retry_count: number;
  status: 'pending' | 'syncing' | 'failed' | 'conflict';
  last_error?: string;
  server_snapshot?: Record<string, unknown>;
}
