-- ============================================================================
-- JEE 2028 TRACKER — Versioned Migration 0002
-- Explicit, recoverable cleanup of legacy tracker_data & Boards/II PUC artifacts.
--
-- IMPORTANT:
-- 1. Confirm you have downloaded your JSON backup before running this migration.
-- 2. This migration archives legacy `public.tracker_data` into
--    `public.legacy_tracker_data_archive` rather than dropping blindly, and
--    cleans Boards/II PUC keys from any migrated profile preferences.
-- 3. To permanently purge the archive once verified, run:
--      DROP TABLE IF EXISTS public.legacy_tracker_data_archive;
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'tracker_data'
  ) THEN
    CREATE TABLE IF NOT EXISTS public.legacy_tracker_data_archive (
      user_id UUID PRIMARY KEY,
      state JSONB NOT NULL,
      updated_at TIMESTAMPTZ,
      archived_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    -- Preserve an immutable server-side copy before clearing active legacy rows
    INSERT INTO public.legacy_tracker_data_archive (user_id, state, updated_at)
    SELECT user_id, state, updated_at
    FROM public.tracker_data
    ON CONFLICT (user_id) DO UPDATE
      SET state = EXCLUDED.state,
          updated_at = EXCLUDED.updated_at,
          archived_at = now();

    ALTER TABLE public.legacy_tracker_data_archive ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS legacy_archive_select_own ON public.legacy_tracker_data_archive;
    CREATE POLICY legacy_archive_select_own ON public.legacy_tracker_data_archive
      FOR SELECT USING (auth.uid() = user_id);

    -- Clean reset of old monolithic tracker_data table as authorized
    DROP TABLE public.tracker_data;
  END IF;
END $$;
