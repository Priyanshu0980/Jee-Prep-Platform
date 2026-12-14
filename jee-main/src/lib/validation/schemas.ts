import { z } from 'zod';

export const profileOnboardingSchema = z.object({
  display_name: z.string().trim().min(1, 'Display name is required').max(60),
  target_year: z.literal(2028),
  target_exams: z.array(z.enum(['JEE Main', 'JEE Advanced'])).min(1, 'Select at least one exam target'),
  prep_type: z.enum(['Dropper', 'Class 12', 'Class 11', 'Other']),
  timezone: z.string().trim().min(2).max(80),
  daily_study_goal_hours: z.coerce.number().min(1).max(18),
  coaching_name: z.string().trim().max(80).default(''),
});

export const practiceLogSchema = z.object({
  subject: z.enum(['Physics', 'Chemistry', 'Mathematics']),
  chapter_name: z.string().trim().min(1, 'Chapter is required').max(120),
  topic_name: z.string().trim().max(120).default(''),
  practice_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date'),
  source: z.enum(['Marks App', 'Coaching', 'Books', 'DPP', 'PYQ', 'Coaching Sheet', 'Module', 'Self-Practice', 'Online', 'Custom']),
  relevance: z.enum(['JEE Main', 'JEE Advanced', 'Both']),
  difficulty: z.enum(['Easy', 'Medium', 'Hard', 'Mixed']),
  attempted: z.coerce.number().int().min(1, 'Attempted must be >= 1').max(1000),
  correct: z.coerce.number().int().min(0).max(1000),
  incorrect: z.coerce.number().int().min(0).max(1000),
  time_spent_minutes: z.coerce.number().int().min(0).max(720),
  notes: z.string().trim().max(500).default(''),
}).refine((d) => d.correct + d.incorrect <= d.attempted, {
  message: 'Correct + incorrect cannot exceed total questions',
  path: ['correct'],
});

export const mistakeSchema = z.object({
  question_ref: z.string().trim().max(120).default(''),
  subject: z.enum(['Physics', 'Chemistry', 'Mathematics']),
  chapter_name: z.string().trim().min(1, 'Chapter is required').max(120),
  source: z.string().trim().max(80).default(''),
  category: z.enum([
    'Conceptual',
    'Calculation',
    'Formula',
    'Misinterpretation',
    'Question-Reading',
    'Time-Management',
    'Memory/Revision',
    'Other',
  ]),
  mistake_explanation: z.string().trim().min(3, 'Describe what went wrong').max(1000),
  correct_approach: z.string().trim().max(1000).default(''),
  key_concept: z.string().trim().max(500).default(''),
});

export const taskSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(160),
  subject: z.string().trim().max(40).default(''),
  chapter_name: z.string().trim().max(120).default(''),
  priority: z.enum(['H', 'M', 'L']),
  due_date: z.string().nullable(),
  scheduled_start: z.string().nullable(),
  estimated_minutes: z.coerce.number().int().min(5).max(720),
  is_recurring: z.boolean().default(false),
  recurrence_rule: z.enum(['daily', 'weekdays', 'weekly']).nullable(),
  notes: z.string().trim().max(500).default(''),
});

export const backupEnvelopeSchema = z.object({
  schemaVersion: z.literal(2),
  exportedAt: z.string(),
  app: z.enum(['CanonEvent-2028', 'ApexJEE-2028']),
  data: z.object({
    syllabus_chapters: z.array(z.record(z.unknown())).default([]),
    chapter_progress: z.array(z.record(z.unknown())).default([]),
    study_sessions: z.array(z.record(z.unknown())).default([]),
    daily_notes: z.array(z.record(z.unknown())).default([]),
    tasks: z.array(z.record(z.unknown())).default([]),
    tests: z.array(z.record(z.unknown())).default([]),
    test_papers: z.array(z.record(z.unknown())).default([]),
    practice_logs: z.array(z.record(z.unknown())).default([]),
    mistakes: z.array(z.record(z.unknown())).default([]),
    backlog_items: z.array(z.record(z.unknown())).default([]),
    sleep_logs: z.array(z.record(z.unknown())).default([]),
    revision_schedules: z.array(z.record(z.unknown())).optional().default([]),
    report_cards: z.array(z.record(z.unknown())).optional().default([]),
    break_records: z.array(z.record(z.unknown())).optional().default([]),
    chapter_progress_history: z.array(z.record(z.unknown())).optional().default([]),
    ai_memories: z.array(z.record(z.unknown())).optional().default([]),
  }),
});
