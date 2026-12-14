import Dexie, { type Table } from 'dexie';
import type {
  AiActionLogItem,
  AiConversation,
  AiMemoryItem,
  AiMessage,
  BacklogItem,
  BreakRecord,
  ChapterProgress,
  ChapterProgressHistory,
  DailyNote,
  MistakeEntry,
  MockTest,
  OutboxOperation,
  PracticeLog,
  ReportCard,
  RevisionSchedule,
  SleepLog,
  StudySession,
  StudyTask,
  SyllabusChapter,
  TestPaper,
  UserProfile,
} from '../../types/domain';

export interface ActiveTimerSnapshot {
  user_id: string;
  isRunning: boolean;
  mode: 'stopwatch' | 'pomodoro' | 'custom';
  targetMinutes: number;
  subject: string;
  chapterId: string | null;
  chapterName: string;
  studyType: 'Study' | 'Practice' | 'PYQs' | 'Revision' | 'Test' | 'Analysis';
  notes: string;
  startedAtMs: number | null;
  accumulatedMs: number;
  clientOpId: string;
  updatedAtMs: number;
}

export class CanonEventOfflineDB extends Dexie {
  profiles!: Table<UserProfile, string>;
  syllabus_chapters!: Table<SyllabusChapter, string>;
  chapter_progress!: Table<ChapterProgress, string>;
  chapter_progress_history!: Table<ChapterProgressHistory, string>;
  study_sessions!: Table<StudySession, string>;
  break_records!: Table<BreakRecord, string>;
  daily_notes!: Table<DailyNote, string>;
  tasks!: Table<StudyTask, string>;
  tests!: Table<MockTest, string>;
  test_papers!: Table<TestPaper, string>;
  practice_logs!: Table<PracticeLog, string>;
  mistakes!: Table<MistakeEntry, string>;
  backlog_items!: Table<BacklogItem, string>;
  sleep_logs!: Table<SleepLog, string>;
  revision_schedules!: Table<RevisionSchedule, string>;
  report_cards!: Table<ReportCard, string>;
  ai_conversations!: Table<AiConversation, string>;
  ai_messages!: Table<AiMessage, string>;
  ai_memories!: Table<AiMemoryItem, string>;
  ai_action_history!: Table<AiActionLogItem, string>;
  outbox!: Table<OutboxOperation, string>;
  active_timers!: Table<ActiveTimerSnapshot, string>;

  constructor(name = 'canonevent_2028_db') {
    super(name);
    this.version(1).stores({
      profiles: 'id',
      syllabus_chapters: 'id, user_id, [user_id+subject], deleted_at',
      chapter_progress: 'id, user_id, [user_id+chapter_id], deleted_at',
      chapter_progress_history: 'id, user_id, chapter_id, created_at',
      study_sessions: 'id, user_id, started_at, deleted_at',
      break_records: 'id, user_id, started_at, deleted_at',
      daily_notes: 'id, user_id, [user_id+note_date], deleted_at',
      tasks: 'id, user_id, due_date, status, deleted_at',
      tests: 'id, user_id, test_date, exam_type, deleted_at',
      test_papers: 'id, user_id, test_id, deleted_at',
      practice_logs: 'id, user_id, practice_date, subject, deleted_at',
      mistakes: 'id, user_id, next_review_date, status, deleted_at',
      backlog_items: 'id, user_id, status, subject, deleted_at',
      sleep_logs: 'id, user_id, [user_id+sleep_date], deleted_at',
      revision_schedules: 'id, user_id, due_date, status, deleted_at',
      report_cards: 'id, user_id, period_type, period_start, deleted_at',
      ai_conversations: 'id, user_id, updated_at, deleted_at',
      ai_messages: 'id, user_id, conversation_id, created_at',
      ai_memories: 'id, user_id, category, deleted_at',
      ai_action_history: 'id, user_id, created_at',
      outbox: 'op_id, user_id, status, table, record_id, client_timestamp',
      active_timers: 'user_id',
    });
  }
}

export const db = new CanonEventOfflineDB();

export async function clearAllLocalDataForUser(userId: string): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.profiles,
      db.syllabus_chapters,
      db.chapter_progress,
      db.chapter_progress_history,
      db.study_sessions,
      db.break_records,
      db.daily_notes,
      db.tasks,
      db.tests,
      db.test_papers,
      db.practice_logs,
      db.mistakes,
      db.backlog_items,
      db.sleep_logs,
      db.revision_schedules,
      db.report_cards,
      db.ai_conversations,
      db.ai_messages,
      db.ai_memories,
      db.ai_action_history,
      db.outbox,
      db.active_timers,
    ],
    async () => {
      await db.profiles.where('id').equals(userId).delete();
      await db.syllabus_chapters.where('user_id').equals(userId).delete();
      await db.chapter_progress.where('user_id').equals(userId).delete();
      await db.chapter_progress_history.where('user_id').equals(userId).delete();
      await db.study_sessions.where('user_id').equals(userId).delete();
      await db.break_records.where('user_id').equals(userId).delete();
      await db.daily_notes.where('user_id').equals(userId).delete();
      await db.tasks.where('user_id').equals(userId).delete();
      await db.tests.where('user_id').equals(userId).delete();
      await db.test_papers.where('user_id').equals(userId).delete();
      await db.practice_logs.where('user_id').equals(userId).delete();
      await db.mistakes.where('user_id').equals(userId).delete();
      await db.backlog_items.where('user_id').equals(userId).delete();
      await db.sleep_logs.where('user_id').equals(userId).delete();
      await db.revision_schedules.where('user_id').equals(userId).delete();
      await db.report_cards.where('user_id').equals(userId).delete();
      await db.ai_conversations.where('user_id').equals(userId).delete();
      await db.ai_messages.where('user_id').equals(userId).delete();
      await db.ai_memories.where('user_id').equals(userId).delete();
      await db.ai_action_history.where('user_id').equals(userId).delete();
      await db.outbox.where('user_id').equals(userId).delete();
      await db.active_timers.where('user_id').equals(userId).delete();
    },
  );
}
