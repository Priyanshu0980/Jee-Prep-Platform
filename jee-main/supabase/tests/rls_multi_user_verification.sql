-- ============================================================================
-- Multi-User Row Level Security (RLS) Verification Script
-- Run inside Supabase SQL Editor or local `supabase db test` to verify User A
-- cannot read, insert, update, or delete User B's data.
-- ============================================================================

BEGIN;

-- Create two synthetic test users in auth.users
INSERT INTO auth.users (id, email)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'rls-test-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'rls-test-b@example.com')
ON CONFLICT (id) DO NOTHING;

-- Insert sample records as User A
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

INSERT INTO public.tasks (id, user_id, title, priority)
VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'User A Task', 'H');

INSERT INTO public.tests (id, user_id, name, source, exam_type, test_date, max_marks, marks_obtained)
VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '11111111-1111-1111-1111-111111111111', 'User A Test', 'Quizrr', 'JEE Main', '2026-12-10', 300, 210);

INSERT INTO public.report_cards (id, user_id, period_type, period_start, period_end, title)
VALUES ('cccccccc-cccc-cccc-cccc-cccccccccccc', '11111111-1111-1111-1111-111111111111', 'weekly', '2026-12-07', '2026-12-13', 'User A Weekly Report');

INSERT INTO public.ai_conversations (id, user_id, title, active_mode)
VALUES ('dddddddd-dddd-dddd-dddd-dddddddddddd', '11111111-1111-1111-1111-111111111111', 'User A Myno AI Chat', 'mentor');

-- Switch session context to User B
SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);

DO $$
DECLARE
  leaked_tasks INT;
  leaked_tests INT;
  leaked_reports INT;
  leaked_ai INT;
  cross_insert_failed BOOLEAN := FALSE;
BEGIN
  SELECT count(*) INTO leaked_tasks FROM public.tasks WHERE user_id = '11111111-1111-1111-1111-111111111111';
  IF leaked_tasks > 0 THEN
    RAISE EXCEPTION 'RLS VIOLATION: User B read User A tasks (%)', leaked_tasks;
  END IF;

  SELECT count(*) INTO leaked_tests FROM public.tests WHERE user_id = '11111111-1111-1111-1111-111111111111';
  IF leaked_tests > 0 THEN
    RAISE EXCEPTION 'RLS VIOLATION: User B read User A tests (%)', leaked_tests;
  END IF;

  SELECT count(*) INTO leaked_reports FROM public.report_cards WHERE user_id = '11111111-1111-1111-1111-111111111111';
  IF leaked_reports > 0 THEN
    RAISE EXCEPTION 'RLS VIOLATION: User B read User A report_cards (%)', leaked_reports;
  END IF;

  SELECT count(*) INTO leaked_ai FROM public.ai_conversations WHERE user_id = '11111111-1111-1111-1111-111111111111';
  IF leaked_ai > 0 THEN
    RAISE EXCEPTION 'RLS VIOLATION: User B read User A ai_conversations (%)', leaked_ai;
  END IF;

  -- Attempt cross-user update
  UPDATE public.tasks SET title = 'Hacked' WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  IF FOUND THEN
    RAISE EXCEPTION 'RLS VIOLATION: User B updated User A task';
  END IF;

  -- Attempt cross-user delete
  DELETE FROM public.tasks WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  IF FOUND THEN
    RAISE EXCEPTION 'RLS VIOLATION: User B deleted User A task';
  END IF;

  -- Attempt spoofing user_id on insert
  BEGIN
    INSERT INTO public.tasks (user_id, title) VALUES ('11111111-1111-1111-1111-111111111111', 'Spoofed');
  EXCEPTION WHEN OTHERS THEN
    cross_insert_failed := TRUE;
  END;

  IF NOT cross_insert_failed THEN
    RAISE EXCEPTION 'RLS VIOLATION: User B inserted a row with User A user_id';
  END IF;
END $$;

ROLLBACK;
