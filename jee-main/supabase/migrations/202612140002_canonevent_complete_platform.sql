-- ============================================================================
-- CanonEvent — Versioned Migration 0004 (Complete Product Schema)
-- Preserves all existing data & extends CanonEvent with:
--   1. Invite-only registration & Owner bootstrap (`app_access_grants`)
--   2. Hybrid chapter progress history, study break records, adaptive targets
--   3. Test attachments bucket & table, mistake history, PDF report metadata
--   4. Myno AI memories, AI action audit/undo log, AI preferences
--   5. Integrations (Groq, Resend, PostHog, Google Calendar history)
--   6. Security activity, MFA recovery codes, backups log
--   7. Shared Workspaces (members, invites, tasks, goals, comments, chat, files)
-- ============================================================================

-- 1. INVITE-ONLY ACCESS GRANTS
CREATE TABLE IF NOT EXISTS public.app_access_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  invite_code TEXT UNIQUE,
  invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NULL,
  accepted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  accepted_at TIMESTAMPTZ NULL,
  revoked_at TIMESTAMPTZ NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.app_access_grants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS access_grants_select_own ON public.app_access_grants;
CREATE POLICY access_grants_select_own ON public.app_access_grants
  FOR SELECT TO authenticated
  USING (
    lower(email) = lower(coalesce(auth.jwt()->>'email', ''))
    OR accepted_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.app_access_grants g
      WHERE g.accepted_by = auth.uid() AND g.role IN ('owner', 'admin') AND g.revoked_at IS NULL
    )
  );

-- 2. SYL & CHAPTER PROGRESS EXTENSIONS (Main vs Adv + Chemistry divisions + Audit Trail)
ALTER TABLE public.syllabus_chapters
  ADD COLUMN IF NOT EXISTS division TEXT NOT NULL DEFAULT 'General'
    CHECK (division IN ('General', 'Physical', 'Organic', 'Inorganic'));

ALTER TABLE public.chapter_progress
  ADD COLUMN IF NOT EXISTS theory_pct INT NULL CHECK (theory_pct IS NULL OR (theory_pct BETWEEN 0 AND 100)),
  ADD COLUMN IF NOT EXISTS practice_pct INT NULL CHECK (practice_pct IS NULL OR (practice_pct BETWEEN 0 AND 100)),
  ADD COLUMN IF NOT EXISTS pyq_pct INT NULL CHECK (pyq_pct IS NULL OR (pyq_pct BETWEEN 0 AND 100)),
  ADD COLUMN IF NOT EXISTS revision_pct INT NULL CHECK (revision_pct IS NULL OR (revision_pct BETWEEN 0 AND 100)),
  ADD COLUMN IF NOT EXISTS test_perf_pct INT NULL CHECK (test_perf_pct IS NULL OR (test_perf_pct BETWEEN 0 AND 100)),
  ADD COLUMN IF NOT EXISTS main_mastery_score INT NULL CHECK (main_mastery_score IS NULL OR (main_mastery_score BETWEEN 0 AND 100)),
  ADD COLUMN IF NOT EXISTS adv_mastery_score INT NULL CHECK (adv_mastery_score IS NULL OR (adv_mastery_score BETWEEN 0 AND 100)),
  ADD COLUMN IF NOT EXISTS mastery_weights_version TEXT NOT NULL DEFAULT 'ce-weights-v1',
  ADD COLUMN IF NOT EXISTS main_pyq_done BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS adv_pyq_done BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.chapter_progress_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  chapter_id UUID NOT NULL REFERENCES public.syllabus_chapters(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('manual', 'study_session', 'practice_log', 'mock_test', 'revision', 'myno_ai')),
  reason TEXT NOT NULL,
  previous_score INT NULL,
  new_score INT NULL,
  delta_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_chapter_progress_hist_user ON public.chapter_progress_history(user_id, chapter_id, created_at DESC);

-- 3. STUDY BREAKS & TARGETS
CREATE TABLE IF NOT EXISTS public.break_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id UUID NULL REFERENCES public.study_sessions(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ NOT NULL,
  duration_seconds INT NOT NULL CHECK (duration_seconds >= 0),
  kind TEXT NOT NULL DEFAULT 'break' CHECK (kind IN ('break', 'inactivity_excluded', 'rest_day')),
  notes TEXT NOT NULL DEFAULT '',
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS public.study_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  period_type TEXT NOT NULL CHECK (period_type IN ('daily', 'weekly')),
  target_date DATE NOT NULL,
  target_study_hours NUMERIC(4,2) NOT NULL DEFAULT 10,
  target_questions INT NOT NULL DEFAULT 60,
  subject_split JSONB NOT NULL DEFAULT '{"Physics":34,"Chemistry":33,"Mathematics":33}'::jsonb,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'myno_approved')),
  notes TEXT NOT NULL DEFAULT '',
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);

-- 4. TEST ATTACHMENTS (Private uploaded screenshots/PDFs/CSVs — detachable independently)
CREATE TABLE IF NOT EXISTS public.test_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  test_id UUID NULL REFERENCES public.tests(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes INT NOT NULL CHECK (file_size_bytes >= 0),
  storage_path TEXT NOT NULL,
  extraction_status TEXT NOT NULL DEFAULT 'pending' CHECK (extraction_status IN ('pending', 'extracted', 'confirmed', 'failed')),
  extracted_payload JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'test-reports',
  'test-reports',
  false,
  15728640,
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/csv', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS test_reports_select ON storage.objects;
CREATE POLICY test_reports_select ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'test-reports' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS test_reports_insert ON storage.objects;
CREATE POLICY test_reports_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'test-reports' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS test_reports_delete ON storage.objects;
CREATE POLICY test_reports_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'test-reports' AND auth.uid()::text = (storage.foldername(name))[1]);

-- 5. MISTAKE CORRECTION HISTORY
CREATE TABLE IF NOT EXISTS public.mistake_correction_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mistake_id UUID NOT NULL REFERENCES public.mistakes(id) ON DELETE CASCADE,
  attempt_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'partial', 'failed')),
  notes TEXT NOT NULL DEFAULT ''
);

-- 6. MYNO AI MEMORIES, PREFERENCES & ACTION HISTORY (AUDIT + UNDO)
CREATE TABLE IF NOT EXISTS public.ai_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  personality TEXT NOT NULL DEFAULT 'balanced' CHECK (personality IN ('balanced', 'strict', 'supportive', 'analytical')),
  auto_execute_routine BOOLEAN NOT NULL DEFAULT TRUE,
  require_confirm_major BOOLEAN NOT NULL DEFAULT TRUE,
  voice_enabled BOOLEAN NOT NULL DEFAULT FALSE CHECK (voice_enabled = FALSE),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_memories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('goal', 'strength', 'weakness', 'routine', 'preference', 'decision')),
  content TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'user' CHECK (source IN ('user', 'myno_inferred')),
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS public.ai_action_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  target_table TEXT NOT NULL,
  target_record_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  previous_snapshot JSONB NULL,
  new_snapshot JSONB NULL,
  status TEXT NOT NULL DEFAULT 'executed' CHECK (status IN ('executed', 'undone', 'failed', 'pending_confirmation')),
  undone_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ai_action_history_user ON public.ai_action_history(user_id, created_at DESC);

-- 7. INTEGRATIONS, ANALYTICS CONSENT, EMAIL & CALENDAR SYNC HISTORY
CREATE TABLE IF NOT EXISTS public.integration_settings (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  groq_insights_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  posthog_analytics_consent BOOLEAN NOT NULL DEFAULT FALSE,
  posthog_replay_consent BOOLEAN NOT NULL DEFAULT FALSE,
  resend_emails_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  resend_weekly_digest BOOLEAN NOT NULL DEFAULT FALSE,
  resend_monthly_digest BOOLEAN NOT NULL DEFAULT FALSE,
  resend_reminders BOOLEAN NOT NULL DEFAULT FALSE,
  calendar_include_historical BOOLEAN NOT NULL DEFAULT FALSE,
  legal_terms_accepted_at TIMESTAMPTZ NULL,
  legal_privacy_accepted_at TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.calendar_event_links
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled', 'error')),
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS last_error TEXT NULL;

CREATE TABLE IF NOT EXISTS public.email_delivery_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('welcome', 'weekly_report', 'monthly_report', 'overall_report', 'reminder', 'security', 'workspace_invite')),
  dedup_key TEXT NULL,
  status TEXT NOT NULL CHECK (status IN ('sent', 'skipped', 'failed')),
  provider_message_id TEXT NULL,
  error_message TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. NOTIFICATIONS LOG & EXTENDED PREFERENCES
ALTER TABLE public.notification_preferences
  ADD COLUMN IF NOT EXISTS push_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS email_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS quiet_hours_start TEXT NOT NULL DEFAULT '23:00',
  ADD COLUMN IF NOT EXISTS quiet_hours_end TEXT NOT NULL DEFAULT '06:30',
  ADD COLUMN IF NOT EXISTS max_daily_notifications INT NOT NULL DEFAULT 8;

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app', 'push', 'email')),
  read_at TIMESTAMPTZ NULL,
  snoozed_until TIMESTAMPTZ NULL,
  dismissed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. PDF REPORT METADATA & BACKUP HISTORY
CREATE TABLE IF NOT EXISTS public.pdf_report_metadata (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  report_card_id UUID NULL REFERENCES public.report_cards(id) ON DELETE SET NULL,
  format TEXT NOT NULL CHECK (format IN ('editorial_pdf', 'compact_analytical_pdf')),
  title TEXT NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.backups_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  backup_type TEXT NOT NULL CHECK (backup_type IN ('manual', 'scheduled_daily')),
  status TEXT NOT NULL CHECK (status IN ('completed', 'verified', 'failed')),
  record_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  includes_attachments BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  restored_verified_at TIMESTAMPTZ NULL
);

-- 10. SECURITY ACTIVITY & MFA RECOVERY CODES
CREATE TABLE IF NOT EXISTS public.security_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  device_label TEXT NOT NULL DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_recovery_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  used_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. SHARED WORKSPACES (STRICTLY EXPLICIT MULTI-USER COLLABORATION)
CREATE TABLE IF NOT EXISTS public.shared_workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  myno_auto_participate BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspace_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.shared_workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  can_view BOOLEAN NOT NULL DEFAULT TRUE,
  can_edit BOOLEAN NOT NULL DEFAULT TRUE,
  can_share BOOLEAN NOT NULL DEFAULT FALSE,
  can_manage BOOLEAN NOT NULL DEFAULT FALSE,
  display_name TEXT NOT NULL DEFAULT '',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(workspace_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.workspace_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.shared_workspaces(id) ON DELETE CASCADE,
  invited_email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  token TEXT NOT NULL UNIQUE,
  invited_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  accepted_at TIMESTAMPTZ NULL,
  revoked_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspace_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.shared_workspaces(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assigned_to UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT 'General',
  chapter_name TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT 'M' CHECK (priority IN ('H', 'M', 'L')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'done')),
  due_date DATE NULL,
  depends_on_task_id UUID NULL REFERENCES public.workspace_tasks(id) ON DELETE SET NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspace_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.shared_workspaces(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  target_value NUMERIC(8,2) NOT NULL DEFAULT 100,
  current_value NUMERIC(8,2) NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'hours',
  deadline DATE NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspace_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.shared_workspaces(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sender_name TEXT NOT NULL DEFAULT 'Member',
  task_id UUID NULL REFERENCES public.workspace_tasks(id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  is_myno_summary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspace_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.shared_workspaces(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  folder TEXT NOT NULL DEFAULT 'General',
  category TEXT NOT NULL DEFAULT 'Notes',
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes INT NOT NULL DEFAULT 0,
  storage_path TEXT NOT NULL,
  current_version INT NOT NULL DEFAULT 1,
  summary_text TEXT NOT NULL DEFAULT '',
  linked_task_id UUID NULL REFERENCES public.workspace_tasks(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspace_file_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id UUID NOT NULL REFERENCES public.workspace_files(id) ON DELETE CASCADE,
  version_number INT NOT NULL,
  storage_path TEXT NOT NULL,
  uploaded_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspace_activity_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.shared_workspaces(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_name TEXT NOT NULL DEFAULT 'Member',
  action TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Shared workspace storage bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('workspace-files', 'workspace-files', false, 20971520)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- RLS POLICIES FOR PERSONAL TABLES
-- ============================================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'chapter_progress_history','break_records','study_targets','test_attachments',
    'mistake_correction_history','ai_memories','ai_action_history',
    'email_delivery_logs','notifications','pdf_report_metadata',
    'backups_log','security_activity','user_recovery_codes'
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

ALTER TABLE public.ai_preferences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ai_preferences_own ON public.ai_preferences;
CREATE POLICY ai_preferences_own ON public.ai_preferences FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

ALTER TABLE public.integration_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS integration_settings_own ON public.integration_settings;
CREATE POLICY integration_settings_own ON public.integration_settings FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- RLS POLICIES FOR SHARED WORKSPACES (MEMBER ISOLATION)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_workspace_member(ws_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.workspace_members
    WHERE workspace_id = ws_id AND user_id = auth.uid() AND can_view = TRUE
  );
$$;

ALTER TABLE public.shared_workspaces ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS shared_ws_select ON public.shared_workspaces;
CREATE POLICY shared_ws_select ON public.shared_workspaces
  FOR SELECT USING (owner_id = auth.uid() OR public.is_workspace_member(id));
DROP POLICY IF EXISTS shared_ws_insert ON public.shared_workspaces;
CREATE POLICY shared_ws_insert ON public.shared_workspaces
  FOR INSERT WITH CHECK (owner_id = auth.uid());
DROP POLICY IF EXISTS shared_ws_update ON public.shared_workspaces;
CREATE POLICY shared_ws_update ON public.shared_workspaces
  FOR UPDATE USING (owner_id = auth.uid());
DROP POLICY IF EXISTS shared_ws_delete ON public.shared_workspaces;
CREATE POLICY shared_ws_delete ON public.shared_workspaces
  FOR DELETE USING (owner_id = auth.uid());

ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ws_members_select ON public.workspace_members;
CREATE POLICY ws_members_select ON public.workspace_members
  FOR SELECT USING (user_id = auth.uid() OR public.is_workspace_member(workspace_id));
DROP POLICY IF EXISTS ws_members_manage ON public.workspace_members;
CREATE POLICY ws_members_manage ON public.workspace_members
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.shared_workspaces sw
      WHERE sw.id = workspace_id AND sw.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.workspace_members wm
      WHERE wm.workspace_id = workspace_id AND wm.user_id = auth.uid() AND wm.can_manage = TRUE
    )
  );

ALTER TABLE public.workspace_invitations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ws_invites_access ON public.workspace_invitations;
CREATE POLICY ws_invites_access ON public.workspace_invitations
  FOR ALL USING (
    lower(invited_email) = lower(coalesce(auth.jwt()->>'email', ''))
    OR public.is_workspace_member(workspace_id)
  );

DO $$
DECLARE
  wtbl TEXT;
BEGIN
  FOREACH wtbl IN ARRAY ARRAY[
    'workspace_tasks','workspace_goals','workspace_messages','workspace_files','workspace_activity_history'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', wtbl);
    EXECUTE format('DROP POLICY IF EXISTS %I_member_rw ON public.%I;', wtbl, wtbl);
    EXECUTE format('CREATE POLICY %I_member_rw ON public.%I FOR ALL USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.is_workspace_member(workspace_id));', wtbl, wtbl);
  END LOOP;
END $$;

ALTER TABLE public.workspace_file_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ws_file_ver_member ON public.workspace_file_versions;
CREATE POLICY ws_file_ver_member ON public.workspace_file_versions
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.workspace_files wf
      WHERE wf.id = file_id AND public.is_workspace_member(wf.workspace_id)
    )
  );

-- Extend theme constraint on profiles to support ('dark', 'light', 'system', 'amoled')
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_theme_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_theme_check CHECK (theme IN ('dark', 'light', 'system', 'amoled'));
