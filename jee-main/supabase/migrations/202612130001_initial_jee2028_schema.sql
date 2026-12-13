-- ============================================================================
-- JEE 2028 TRACKER — Versioned Migration 0001
-- Multi-user normalized PostgreSQL schema with strict Row Level Security (RLS),
-- optimistic versioning, tombstone-based offline sync, and encrypted BYOK /
-- Google Calendar credential isolation.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper trigger: automatically bump updated_at and version on row update
CREATE OR REPLACE FUNCTION public.handle_row_version_and_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  IF TG_OP = 'UPDATE' THEN
    NEW.version := COALESCE(OLD.version, 1) + 1;
  END IF;
  RETURN NEW;
END;
$$;

-- Helper trigger: prevent client from reassigning user_id on UPDATE
CREATE OR REPLACE FUNCTION public.protect_user_id()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Cannot reassign row ownership (user_id is immutable)';
  END IF;
  RETURN NEW;
END;
$$;

-- 1. PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT 'Aspirant',
  target_year INT NOT NULL DEFAULT 2028 CHECK (target_year BETWEEN 2026 AND 2032),
  target_exams TEXT[] NOT NULL DEFAULT ARRAY['JEE Main', 'JEE Advanced'],
  prep_type TEXT NOT NULL DEFAULT 'Dropper' CHECK (prep_type IN ('Dropper', 'Class 12', 'Class 11', 'Other')),
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  daily_study_goal_hours NUMERIC(4,2) NOT NULL DEFAULT 10 CHECK (daily_study_goal_hours BETWEEN 0.5 AND 20),
  coaching_name TEXT NOT NULL DEFAULT '',
  target_main_score INT CHECK (target_main_score IS NULL OR (target_main_score BETWEEN 0 AND 300)),
  target_adv_score INT CHECK (target_adv_score IS NULL OR (target_adv_score BETWEEN 0 AND 360)),
  jee_main_date DATE NOT NULL DEFAULT '2028-01-22',
  jee_adv_date DATE NOT NULL DEFAULT '2028-05-21',
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  sleep_module_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sleep_goal_hours NUMERIC(3,1) NOT NULL DEFAULT 7.5 CHECK (sleep_goal_hours BETWEEN 4 AND 14),
  theme TEXT NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark', 'light', 'amoled')),
  accent TEXT NOT NULL DEFAULT 'electric-blue',
  density TEXT NOT NULL DEFAULT 'comfortable' CHECK (density IN ('compact', 'comfortable')),
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. SYLLABUS CHAPTERS (User-customizable + versioned JEE Main & Advanced catalog)
CREATE TABLE IF NOT EXISTS public.syllabus_chapters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL CHECK (subject IN ('Physics', 'Chemistry', 'Mathematics')),
  name TEXT NOT NULL,
  unit_name TEXT NOT NULL DEFAULT '',
  syllabus_version TEXT NOT NULL DEFAULT 'NTA-JEE-2025-v1',
  is_main BOOLEAN NOT NULL DEFAULT TRUE,
  is_advanced BOOLEAN NOT NULL DEFAULT TRUE,
  weightage_tier TEXT NOT NULL DEFAULT 'medium' CHECK (weightage_tier IN ('high', 'medium', 'low')),
  topics JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order INT NOT NULL DEFAULT 0,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);
CREATE INDEX IF NOT EXISTS idx_syllabus_chapters_user ON public.syllabus_chapters(user_id, subject);

-- 3. CHAPTER PROGRESS
CREATE TABLE IF NOT EXISTS public.chapter_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  chapter_id UUID NOT NULL REFERENCES public.syllabus_chapters(id) ON DELETE CASCADE,
  theory_done BOOLEAN NOT NULL DEFAULT FALSE,
  lectures_done BOOLEAN NOT NULL DEFAULT FALSE,
  notes_done BOOLEAN NOT NULL DEFAULT FALSE,
  examples_done BOOLEAN NOT NULL DEFAULT FALSE,
  practice_done BOOLEAN NOT NULL DEFAULT FALSE,
  dpp_done BOOLEAN NOT NULL DEFAULT FALSE,
  pyq_done BOOLEAN NOT NULL DEFAULT FALSE,
  main_practice_done BOOLEAN NOT NULL DEFAULT FALSE,
  adv_practice_done BOOLEAN NOT NULL DEFAULT FALSE,
  rev1_done BOOLEAN NOT NULL DEFAULT FALSE,
  rev2_done BOOLEAN NOT NULL DEFAULT FALSE,
  rev3_done BOOLEAN NOT NULL DEFAULT FALSE,
  chapter_tests_done INT NOT NULL DEFAULT 0 CHECK (chapter_tests_done >= 0),
  chapter_tests_total INT NOT NULL DEFAULT 4 CHECK (chapter_tests_total >= 0),
  accuracy_pct NUMERIC(5,2) CHECK (accuracy_pct IS NULL OR (accuracy_pct BETWEEN 0 AND 100)),
  confidence INT NOT NULL DEFAULT 3 CHECK (confidence BETWEEN 1 AND 5),
  weakness_level TEXT NOT NULL DEFAULT 'none' CHECK (weakness_level IN ('none', 'low', 'medium', 'high')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN (
    'not_started', 'in_progress', 'theory_completed', 'practice_in_progress',
    'revision_due', 'completed', 'needs_improvement'
  )),
  topic_progress JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_studied_at TIMESTAMPTZ NULL,
  mastery_score NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (mastery_score BETWEEN 0 AND 100),
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL,
  UNIQUE(user_id, chapter_id)
);
CREATE INDEX IF NOT EXISTS idx_chapter_progress_user ON public.chapter_progress(user_id);

-- 4. STUDY SESSIONS (Focus timer + manual logs, idempotent via client_op_id)
CREATE TABLE IF NOT EXISTS public.study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  chapter_id UUID NULL REFERENCES public.syllabus_chapters(id) ON DELETE SET NULL,
  chapter_name TEXT NOT NULL DEFAULT '',
  study_type TEXT NOT NULL DEFAULT 'Study' CHECK (study_type IN ('Study', 'Practice', 'PYQs', 'Revision', 'Test', 'Analysis')),
  mode TEXT NOT NULL DEFAULT 'stopwatch' CHECK (mode IN ('stopwatch', 'pomodoro', 'custom', 'manual')),
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ NOT NULL,
  duration_seconds INT NOT NULL CHECK (duration_seconds >= 0 AND duration_seconds <= 86400),
  notes TEXT NOT NULL DEFAULT '',
  is_manual BOOLEAN NOT NULL DEFAULT FALSE,
  client_op_id TEXT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL,
  UNIQUE(user_id, client_op_id)
);
CREATE INDEX IF NOT EXISTS idx_study_sessions_user_time ON public.study_sessions(user_id, started_at DESC);

-- 5. DAILY NOTES & BREAK DAYS
CREATE TABLE IF NOT EXISTS public.daily_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  note_date DATE NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  goal_hours_override NUMERIC(4,2) NULL,
  is_break_day BOOLEAN NOT NULL DEFAULT FALSE,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL,
  UNIQUE(user_id, note_date)
);

-- 6. TASKS & PLANNER EVENTS
CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT '',
  chapter_name TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT 'M' CHECK (priority IN ('H', 'M', 'L')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done')),
  due_date DATE NULL,
  scheduled_start TEXT NULL,
  estimated_minutes INT NOT NULL DEFAULT 30 CHECK (estimated_minutes >= 0 AND estimated_minutes <= 1440),
  actual_minutes INT NULL CHECK (actual_minutes IS NULL OR actual_minutes >= 0),
  is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
  recurrence_rule TEXT NULL CHECK (recurrence_rule IS NULL OR recurrence_rule IN ('daily', 'weekdays', 'weekly')),
  last_completed_date DATE NULL,
  notes TEXT NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'manual',
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);
CREATE INDEX IF NOT EXISTS idx_tasks_user_due ON public.tasks(user_id, due_date);

-- 7. MOCK TESTS
CREATE TABLE IF NOT EXISTS public.tests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'Quizrr' CHECK (source IN ('Quizrr', 'Offline Coaching', 'Other Test Series', 'Custom')),
  exam_type TEXT NOT NULL DEFAULT 'JEE Main' CHECK (exam_type IN ('JEE Main', 'JEE Advanced')),
  test_scope TEXT NOT NULL DEFAULT 'Full Syllabus' CHECK (test_scope IN ('Full Syllabus', 'Part Test', 'Chapter Test')),
  test_date DATE NOT NULL,
  duration_minutes INT NOT NULL DEFAULT 180 CHECK (duration_minutes > 0),
  max_marks NUMERIC(6,2) NOT NULL DEFAULT 300 CHECK (max_marks > 0),
  marks_obtained NUMERIC(6,2) NULL,
  is_draft BOOLEAN NOT NULL DEFAULT FALSE,
  is_combined_advanced BOOLEAN NOT NULL DEFAULT FALSE,
  marking_scheme JSONB NOT NULL DEFAULT '{"correct":4,"incorrect":1,"partial":0,"schemeLabel":"Standard +4/-1"}'::jsonb,
  user_rank INT NULL CHECK (user_rank IS NULL OR user_rank >= 1),
  user_percentile NUMERIC(6,3) NULL CHECK (user_percentile IS NULL OR (user_percentile BETWEEN 0 AND 100)),
  observations TEXT NOT NULL DEFAULT '',
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);
CREATE INDEX IF NOT EXISTS idx_tests_user_date ON public.tests(user_id, test_date DESC);

-- 8. TEST PAPERS (Supports JEE Main single paper or JEE Advanced Paper 1 & Paper 2)
CREATE TABLE IF NOT EXISTS public.test_papers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  test_id UUID NOT NULL REFERENCES public.tests(id) ON DELETE CASCADE,
  paper_number INT NOT NULL DEFAULT 1 CHECK (paper_number IN (1, 2)),
  max_marks NUMERIC(6,2) NOT NULL DEFAULT 180 CHECK (max_marks > 0),
  marks_obtained NUMERIC(6,2) NULL,
  duration_minutes INT NOT NULL DEFAULT 180 CHECK (duration_minutes > 0),
  subject_results JSONB NOT NULL DEFAULT '{}'::jsonb,
  chapter_results JSONB NOT NULL DEFAULT '[]'::jsonb,
  question_type_results JSONB NOT NULL DEFAULT '[]'::jsonb,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL,
  UNIQUE(test_id, paper_number)
);
CREATE INDEX IF NOT EXISTS idx_test_papers_user_test ON public.test_papers(user_id, test_id);

-- 9. PRACTICE LOGS
CREATE TABLE IF NOT EXISTS public.practice_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL CHECK (subject IN ('Physics', 'Chemistry', 'Mathematics')),
  chapter_name TEXT NOT NULL DEFAULT '',
  topic_name TEXT NOT NULL DEFAULT '',
  practice_date DATE NOT NULL,
  source TEXT NOT NULL DEFAULT 'DPP' CHECK (source IN ('DPP', 'PYQ', 'Coaching Sheet', 'Module', 'Self-Practice', 'Online', 'Custom')),
  relevance TEXT NOT NULL DEFAULT 'JEE Main' CHECK (relevance IN ('JEE Main', 'JEE Advanced', 'Both')),
  difficulty TEXT NOT NULL DEFAULT 'Mixed' CHECK (difficulty IN ('Easy', 'Medium', 'Hard', 'Mixed')),
  attempted INT NOT NULL CHECK (attempted > 0),
  correct INT NOT NULL CHECK (correct >= 0),
  incorrect INT NOT NULL DEFAULT 0 CHECK (incorrect >= 0),
  unattempted INT NOT NULL DEFAULT 0 CHECK (unattempted >= 0),
  time_spent_minutes INT NOT NULL DEFAULT 0 CHECK (time_spent_minutes >= 0),
  notes TEXT NOT NULL DEFAULT '',
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL,
  CONSTRAINT practice_counts_valid CHECK (correct + incorrect <= attempted)
);
CREATE INDEX IF NOT EXISTS idx_practice_logs_user_date ON public.practice_logs(user_id, practice_date DESC);

-- 10. MISTAKE NOTEBOOK
CREATE TABLE IF NOT EXISTS public.mistakes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_ref TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL CHECK (subject IN ('Physics', 'Chemistry', 'Mathematics')),
  chapter_name TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL CHECK (category IN (
    'Conceptual', 'Calculation', 'Formula', 'Misinterpretation',
    'Question-Reading', 'Time-Management', 'Memory/Revision', 'Other'
  )),
  mistake_explanation TEXT NOT NULL,
  correct_approach TEXT NOT NULL DEFAULT '',
  key_concept TEXT NOT NULL DEFAULT '',
  attachment_path TEXT NULL,
  status TEXT NOT NULL DEFAULT 'needs_review' CHECK (status IN ('needs_review', 'reviewed', 'reattempted_ok', 'reattempted_fail')),
  next_review_date DATE NULL,
  review_count INT NOT NULL DEFAULT 0 CHECK (review_count >= 0),
  last_reviewed_at TIMESTAMPTZ NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);
CREATE INDEX IF NOT EXISTS idx_mistakes_user_review ON public.mistakes(user_id, next_review_date);

-- 11. BACKLOG ITEMS
CREATE TABLE IF NOT EXISTS public.backlog_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'Chapter' CHECK (kind IN ('Chapter', 'Topic', 'Lecture', 'DPP', 'Practice', 'Revision', 'Test Analysis')),
  subject TEXT NOT NULL CHECK (subject IN ('Physics', 'Chemistry', 'Mathematics', 'General')),
  chapter_name TEXT NOT NULL DEFAULT '',
  estimated_minutes INT NOT NULL DEFAULT 60 CHECK (estimated_minutes > 0),
  target_date DATE NULL,
  manual_priority TEXT NULL CHECK (manual_priority IS NULL OR manual_priority IN ('H', 'M', 'L')),
  computed_priority_score NUMERIC(5,2) NOT NULL DEFAULT 50,
  priority_factors JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'completed')),
  notes TEXT NOT NULL DEFAULT '',
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);
CREATE INDEX IF NOT EXISTS idx_backlog_user_status ON public.backlog_items(user_id, status);

-- 12. SLEEP & RECOVERY LOGS (Optional user module, non-medical)
CREATE TABLE IF NOT EXISTS public.sleep_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sleep_date DATE NOT NULL,
  bedtime TEXT NOT NULL,
  wake_time TEXT NOT NULL,
  duration_minutes INT NOT NULL CHECK (duration_minutes BETWEEN 30 AND 1200),
  quality_note TEXT NOT NULL DEFAULT '',
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL,
  UNIQUE(user_id, sleep_date)
);

-- 13. USER AI CREDENTIALS (Encrypted BYOK — ciphertext isolated from client)
CREATE TABLE IF NOT EXISTS public.user_ai_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  encrypted_api_key TEXT NOT NULL,
  iv TEXT NOT NULL,
  key_hint TEXT NOT NULL,
  selected_model TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
  is_valid BOOLEAN NOT NULL DEFAULT FALSE,
  last_validated_at TIMESTAMPTZ NULL,
  last_error TEXT NULL,
  allowed_context JSONB NOT NULL DEFAULT '{"study":true,"syllabus":true,"tests":true,"practice":true,"mistakes":true,"backlog":true,"planner":true}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 14. AI USAGE LOGS
CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('mentor', 'test_analyst', 'planner', 'doubt')),
  model TEXT NOT NULL,
  prompt_tokens INT NOT NULL DEFAULT 0,
  output_tokens INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ok',
  error_code TEXT NULL,
  context_sections TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_user_time ON public.ai_usage_logs(user_id, created_at DESC);

-- 15. GOOGLE CALENDAR CONNECTIONS (Refresh token encrypted server-side)
CREATE TABLE IF NOT EXISTS public.calendar_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  google_email TEXT NOT NULL DEFAULT '',
  encrypted_refresh_token TEXT NOT NULL,
  token_iv TEXT NOT NULL,
  selected_calendar_id TEXT NOT NULL DEFAULT 'primary',
  selected_calendar_name TEXT NOT NULL DEFAULT 'Primary',
  sync_study_blocks BOOLEAN NOT NULL DEFAULT TRUE,
  sync_tests BOOLEAN NOT NULL DEFAULT TRUE,
  sync_revisions BOOLEAN NOT NULL DEFAULT TRUE,
  sync_deadlines BOOLEAN NOT NULL DEFAULT TRUE,
  last_synced_at TIMESTAMPTZ NULL,
  sync_status TEXT NOT NULL DEFAULT 'connected',
  last_error TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 16. CALENDAR EVENT LINKS (Idempotent event sync mapping)
CREATE TABLE IF NOT EXISTS public.calendar_event_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  local_entity_type TEXT NOT NULL CHECK (local_entity_type IN ('task', 'test', 'revision', 'study_block')),
  local_entity_id UUID NOT NULL,
  google_calendar_id TEXT NOT NULL,
  google_event_id TEXT NOT NULL,
  etag TEXT NULL,
  last_synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, local_entity_type, local_entity_id)
);

-- 17. NOTIFICATION PREFERENCES
CREATE TABLE IF NOT EXISTS public.notification_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  revision_due BOOLEAN NOT NULL DEFAULT TRUE,
  upcoming_test BOOLEAN NOT NULL DEFAULT TRUE,
  task_deadline BOOLEAN NOT NULL DEFAULT TRUE,
  sync_alerts BOOLEAN NOT NULL DEFAULT TRUE,
  daily_reminder_time TEXT NOT NULL DEFAULT '08:00',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- TRIGGERS: version + updated_at + user_id immutability + new user profile
-- ============================================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'syllabus_chapters','chapter_progress','study_sessions','daily_notes',
    'tasks','tests','test_papers','practice_logs','mistakes','backlog_items','sleep_logs'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_version_%I ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_version_%I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.handle_row_version_and_timestamp();', tbl, tbl);
    EXECUTE format('DROP TRIGGER IF EXISTS trg_protect_uid_%I ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_protect_uid_%I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.protect_user_id();', tbl, tbl);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
      NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''),
      split_part(COALESCE(NEW.email, 'Aspirant'), '@', 1)
    )
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.notification_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) ON EVERY USER-OWNED TABLE
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY profiles_select_own ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY profiles_insert_own ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_delete_own ON public.profiles FOR DELETE USING (auth.uid() = id);

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'syllabus_chapters','chapter_progress','study_sessions','daily_notes',
    'tasks','tests','test_papers','practice_logs','mistakes','backlog_items',
    'sleep_logs','ai_usage_logs','calendar_event_links','notification_preferences'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I_select ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE POLICY %I_select ON public.%I FOR SELECT USING (auth.uid() = user_id);', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I_insert ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE POLICY %I_insert ON public.%I FOR INSERT WITH CHECK (auth.uid() = user_id);', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I_update ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE POLICY %I_update ON public.%I FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I_delete ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE POLICY %I_delete ON public.%I FOR DELETE USING (auth.uid() = user_id);', tbl, tbl);
  END LOOP;
END $$;

-- Strict server-only access for encrypted secrets tables:
-- RLS enabled, and NO client SELECT/INSERT/UPDATE policies for authenticated/anon!
-- Only Edge Functions using SUPABASE_SERVICE_ROLE_KEY (which bypasses RLS) after
-- explicitly verifying auth.uid() can read or write encrypted credentials/tokens.
ALTER TABLE public.user_ai_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_connections ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.user_ai_credentials FROM anon, authenticated;
REVOKE ALL ON public.calendar_connections FROM anon, authenticated;

-- Safe metadata-only view for client status checks
CREATE OR REPLACE VIEW public.user_ai_credential_status
WITH (security_invoker = false)
AS
SELECT
  user_id,
  key_hint,
  selected_model,
  is_valid,
  last_validated_at,
  last_error,
  allowed_context,
  updated_at
FROM public.user_ai_credentials
WHERE user_id = auth.uid();

GRANT SELECT ON public.user_ai_credential_status TO authenticated;

-- ============================================================================
-- STORAGE BUCKET & USER-SCOPED POLICIES FOR MISTAKE ATTACHMENTS
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'mistake-attachments',
  'mistake-attachments',
  false,
  5242880,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS mistake_attachments_select ON storage.objects;
CREATE POLICY mistake_attachments_select ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'mistake-attachments' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS mistake_attachments_insert ON storage.objects;
CREATE POLICY mistake_attachments_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'mistake-attachments' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS mistake_attachments_delete ON storage.objects;
CREATE POLICY mistake_attachments_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'mistake-attachments' AND auth.uid()::text = (storage.foldername(name))[1]);
