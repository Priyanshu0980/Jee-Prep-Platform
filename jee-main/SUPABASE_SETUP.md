# Supabase Setup Guide (Fresh Project)

This project targets a brand-new Supabase project. Do not reuse deleted project IDs.

---

## 1. Create a New Supabase Project

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard) and click **New Project**.
2. Choose your organization, project name (e.g., `canonevent-jee-2028`), database password, and closest region (e.g., **Mumbai `ap-south-1`** for `Asia/Kolkata`).
3. Wait for the database to finish provisioning.
4. Open **Project Settings -> API** and copy:
   - **Project URL** -> `VITE_SUPABASE_URL`
   - **Publishable key** (or anon public key) -> `VITE_SUPABASE_PUBLISHABLE_KEY`

---

## 2. Apply Versioned SQL Migrations

Apply the SQL files in `supabase/migrations/` **in exact chronological order** using either the **Supabase SQL Editor** or the **Supabase CLI** (`supabase db push`):

1. `supabase/migrations/202612130001_initial_jee2028_schema.sql`
   - Creates `profiles`, `syllabus_chapters`, `chapter_progress`, `study_sessions`, `daily_notes`, `tasks`, `tests`, `test_papers`, `practice_logs`, `mistakes`, `backlog_items`, `sleep_logs`, `user_ai_credentials`, `ai_usage_logs`, `calendar_connections`, `calendar_event_links`, `notification_preferences`, plus triggers, storage bucket `mistake-attachments`, and strict RLS.
2. `supabase/migrations/202612130002_legacy_cleanup_and_reset.sql`
   - Ensures no legacy Boards / II PUC tables or constraints remain on fresh/reset environments.
3. `supabase/migrations/202612140001_canonevent_reports_and_ai_history.sql`
   - Creates `user_preferences`, `revision_schedules`, `report_cards`, `ai_conversations`, `ai_messages` with RLS and sets the default Gemini model to `gemini-4-hydrogen`.
4. `supabase/migrations/202612140002_canonevent_complete_platform.sql`
   - Adds `app_access_grants` (invite-only registration), `chapter_progress_history`, `break_records`, `study_targets`, `test_attachments` (+ private `test-reports` storage bucket), `mistake_correction_history`, `ai_preferences`, `ai_memories`, `ai_action_history`, `integration_settings`, `email_delivery_logs`, `notifications`, `pdf_report_metadata`, `backups_log`, `security_activity`, `user_recovery_codes`, and the `shared_workspaces` suite (+ `workspace-files` storage bucket) with strict RLS.

---

## 3. Verify Multi-User Row Level Security (RLS)

Run `supabase/tests/rls_multi_user_verification.sql` inside the Supabase SQL Editor (it runs inside a transaction and finishes with `ROLLBACK;` so no test users remain). Verify it executes cleanly without raising any `RLS VIOLATION` errors.

---

## 4. Set Edge Function Secrets & Deploy Functions

Install/link Supabase CLI and set server-only secrets (never prefix with `VITE_`):

```bash
supabase login
supabase link --project-ref <your-new-project-ref>

# Required for AES-GCM encryption of user Gemini API keys & Calendar tokens:
# Generate a random 64-character hex string first!
supabase secrets set AI_ENCRYPTION_SECRET=<64-char-random-hex-secret>
```

If using Groq Insights, Resend Emails, Owner provisioning, or Google Calendar sync, also set:

```bash
supabase secrets set OWNER_EMAIL=<initial-owner-gmail>
supabase secrets set GROQ_API_KEY=<your-groq-api-key>
supabase secrets set RESEND_API_KEY=<your-resend-api-key>
supabase secrets set RESEND_FROM_EMAIL="CanonEvent <notifications@your-verified-domain.com>"
supabase secrets set GOOGLE_CALENDAR_CLIENT_ID=<your-calendar-oauth-client-id>
supabase secrets set GOOGLE_CALENDAR_CLIENT_SECRET=<your-calendar-oauth-client-secret>
```

Deploy all 7 Edge Functions:

```bash
supabase functions deploy auth-access
supabase functions deploy ai-credentials
supabase functions deploy ai-chat
supabase functions deploy groq-insights
supabase functions deploy resend-email
supabase functions deploy calendar
supabase functions deploy account
```

All 7 functions enforce JWT verification (`verify_jwt = true` in `supabase/config.toml`) and strict `auth.uid()` scoping via `supabase/functions/_shared/auth.ts`.
