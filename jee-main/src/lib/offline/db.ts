import Dexie, { type Table } from 'dexie';
import type {
  BacklogItem,
  ChapterProgress,
  DailyNote,
  MistakeEntry,
  MockTest,
  OutboxOperation,
  PracticeLog,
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

export class ApexJeeOfflineDB extends Dexie {
  profiles!: Table<UserProfile, string>;
  syllabus_chapters!: Table<SyllabusChapter, string>;
  chapter_progress!: Table<ChapterProgress, string>;
  study_sessions!: Table<StudySession, string>;
  daily_notes!: Table<DailyNote, string>;
  tasks!: Table<StudyTask, string>;
  tests!: Table<MockTest, string>;
  test_papers!: Table<TestPaper, string>;
  practice_logs!: Table<PracticeLog, string>;
  mistakes!: Table<MistakeEntry, string>;
  backlog_items!: Table<BacklogItem, string>;
  sleep_logs!: Table<SleepLog, string>;
  outbox!: Table<OutboxOperation, string>;
  active_timers!: Table<ActiveTimerSnapshot, string>;

  constructor(name = 'apexjee_2028_db') {
    super(name);
    this.version(1).stores({
      profiles: 'id',
      syllabus_chapters: 'id, user_id, [user_id+subject], deleted_at',
      chapter_progress: 'id, user_id, [user_id+chapter_id], deleted_at',
      study_sessions: 'id, user_id, started_at, deleted_at',
      daily_notes: 'id, user_id, [user_id+note_date], deleted_at',
      tasks: 'id, user_id, due_date, status, deleted_at',
      tests: 'id, user_id, test_date, exam_type, deleted_at',
      test_papers: 'id, user_id, test_id, deleted_at',
      practice_logs: 'id, user_id, practice_date, subject, deleted_at',
      mistakes: 'id, user_id, next_review_date, status, deleted_at',
      backlog_items: 'id, user_id, status, subject, deleted_at',
      sleep_logs: 'id, user_id, [user_id+sleep_date], deleted_at',
      outbox: 'op_id, user_id, status, table, record_id, client_timestamp',
      active_timers: 'user_id',
    });
  }
}

export const db = new ApexJeeOfflineDB();

export async function clearAllLocalDataForUser(userId: string): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.profiles,
      db.syllabus_chapters,
      db.chapter_progress,
      db.study_sessions,
      db.daily_notes,
      db.tasks,
      db.tests,
      db.test_papers,
      db.practice_logs,
      db.mistakes,
      db.backlog_items,
      db.sleep_logs,
      db.outbox,
      db.active_timers,
    ],
    async () => {
      await db.profiles.where('id').equals(userId).delete();
      await db.syllabus_chapters.where('user_id').equals(userId).delete();
      await db.chapter_progress.where('user_id').equals(userId).delete();
      await db.study_sessions.where('user_id').equals(userId).delete();
      await db.daily_notes.where('user_id').equals(userId).delete();
      await db.tasks.where('user_id').equals(userId).delete();
      await db.tests.where('user_id').equals(userId).delete();
      await db.test_papers.where('user_id').equals(userId).delete();
      await db.practice_logs.where('user_id').equals(userId).delete();
      await db.mistakes.where('user_id').equals(userId).delete();
      await db.backlog_items.where('user_id').equals(userId).delete();
      await db.sleep_logs.where('user_id').equals(userId).delete();
      await db.outbox.where('user_id').equals(userId).delete();
      await db.active_timers.where('user_id').equals(userId).delete();
    },
  );
}
