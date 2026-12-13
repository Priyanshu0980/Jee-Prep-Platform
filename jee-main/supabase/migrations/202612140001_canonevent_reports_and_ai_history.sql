-- ============================================================================
-- CanonEvent — Versioned Migration 0003
-- Adds Report Cards (Weekly, Monthly, Overall), Revision Schedules,
-- Myno AI Conversation History, and User Preferences with strict RLS.
-- ============================================================================

-- 1. USER PREFERENCES
CREATE TABLE IF NOT EXISTS public.user_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  ai_context_permissions JSONB NOT NULL DEFAULT '{"study_history":true,"tests":true,"syllabus":true,"practice":true,"backlogs":true,"planner":true,"mistakes":true}'::jsonb,
  myno_auto_suggest BOOLEAN NOT NULL DEFAULT TRUE,
  myno_position TEXT NOT NULL DEFAULT 'bottom-right' CHECK (myno_position IN ('bottom-right', 'bottom-left')),
  default_report_timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  pomodoro_focus_minutes INT NOT NULL DEFAULT 50 CHECK (pomodoro_focus_minutes BETWEEN 15 AND 180),
  pomodoro_break_minutes INT NOT NULL DEFAULT 10 CHECK (pomodoro_break_minutes BETWEEN 3 AND 45),
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. REVISION SCHEDULES (Spaced repetition for Chapters & Mistakes)
CREATE TABLE IF NOT EXISTS public.revision_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('chapter', 'mistake', 'topic')),
  entity_id UUID NOT NULL,
  subject TEXT NOT NULL CHECK (subject IN ('Physics', 'Chemistry', 'Mathematics')),
  title TEXT NOT NULL,
  due_date DATE NOT NULL,
  interval_days INT NOT NULL DEFAULT 3 CHECK (interval_days >= 1),
  repetition_count INT NOT NULL DEFAULT 0 CHECK (repetition_count >= 0),
  status TEXT NOT NULL DEFAULT 'due' CHECK (status IN ('due', 'completed', 'skipped', 'rescheduled')),
  notes TEXT NOT NULL DEFAULT '',
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);
CREATE INDEX IF NOT EXISTS idx_revision_schedules_user_due ON public.revision_schedules(user_id, due_date);

-- 3. REPORT CARDS (Weekly, Monthly, Overall)
CREATE TABLE IF NOT EXISTS public.report_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  period_type TEXT NOT NULL CHECK (period_type IN ('weekly', 'monthly', 'overall')),
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  title TEXT NOT NULL,
  status_grade TEXT NOT NULL DEFAULT 'Consistent',
  measured_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  calculated_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  ai_analysis JSONB NULL,
  ai_generated BOOLEAN NOT NULL DEFAULT FALSE,
  model_used TEXT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);
CREATE INDEX IF NOT EXISTS idx_report_cards_user_period ON public.report_cards(user_id, period_type, period_start DESC);

-- 4. MYNO AI CONVERSATIONS & MESSAGES
CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Myno AI Session',
  active_mode TEXT NOT NULL DEFAULT 'mentor' CHECK (
    active_mode IN ('mentor', 'test_analyst', 'planner', 'doubt', 'weekly_report', 'monthly_report', 'overall_report')
  ),
  page_context TEXT NOT NULL DEFAULT '/app',
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_conversations_user ON public.ai_conversations(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'model')),
  mode TEXT NOT NULL DEFAULT 'mentor',
  content TEXT NOT NULL,
  model TEXT NULL,
  context_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ai_messages_conv ON public.ai_messages(conversation_id, created_at ASC);

-- Version & ownership protection triggers
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['user_preferences','revision_schedules','report_cards','ai_conversations']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_version_%I ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_version_%I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.handle_row_version_and_timestamp();', tbl, tbl);
    EXECUTE format('DROP TRIGGER IF EXISTS trg_protect_user_%I ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_protect_user_%I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.protect_user_id();', tbl, tbl);
  END LOOP;
END $$;

DROP TRIGGER IF EXISTS trg_protect_user_ai_messages ON public.ai_messages;
CREATE TRIGGER trg_protect_user_ai_messages
  BEFORE UPDATE ON public.ai_messages
  FOR EACH ROW EXECUTE FUNCTION public.protect_user_id();

-- Initialize user_preferences for new users cleanly alongside profiles
CREATE OR REPLACE FUNCTION public.handle_new_auth_user_canonevent_prefs()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_prefs ON auth.users;
CREATE TRIGGER on_auth_user_created_prefs
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user_canonevent_prefs();

-- Ensure default AI model uses current generation Gemini model
ALTER TABLE public.user_ai_credentials
  ALTER COLUMN selected_model SET DEFAULT 'gemini-4-hydrogen';

-- Strict Row Level Security on every new user-owned table
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['user_preferences','revision_schedules','report_cards','ai_conversations','ai_messages']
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
