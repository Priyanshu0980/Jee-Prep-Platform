# CanonEvent — Track. Analyse. Improve.

**CanonEvent** is a dark-first, offline-first **JEE Main & JEE Advanced 2028** preparation and performance-tracking workspace built with React, TypeScript, Vite, Tailwind CSS, IndexedDB (Dexie), and Supabase.

> Built specifically for serious JEE 2028 aspirants and droppers. Contains **zero Boards or II PUC modules**.

---

## Core Architecture & Modules

### Public Experience
- **Landing Page (`/`)**: Public product showcase with Hero, alternating editorial Feature Showcase, viewport-animated scope metrics, a static **Illustrative product preview** featuring demonstration persona **Harsh** (strictly isolated from live accounts), How It Works, Benefits, 11 FAQs, CTA, and Footer linking to `/privacy` and `/terms`.
- **Google-Only Authentication (`/auth`, `/auth/callback`, `/invite-required`)**: Clean Supabase PKCE Google OAuth sign-in (`openid email profile`) with invite-only access gate + Owner auto-provisioning (`auth-access`). Google Calendar remains disconnected unless explicitly authorized in Settings.
- **Legal Pages (`/privacy`, `/terms`)**: India-framework Privacy Policy & Terms of Service with clear `[OPERATOR_*]` placeholders for deployment ownership details.

### Authenticated Workspace (`/app`)
1. **Overview (`/app`)**: 3-question command centre (*Where am I? What should I do today? How am I progressing?*), daily goals, syllabus mastery, upcoming/latest mock score, contextual Groq Insights card, and quick actions.
2. **Today (`/app/today`)**: Dedicated daily execution hub combining focus goal ring, persistent timer controls, today's tasks, due revisions/mistakes, daily notes, and rest-day toggle.
3. **Syllabus (`/app/syllabus`)**: Versioned JEE Main & Advanced Physics, Chemistry (Physical / Organic / Inorganic divisions + combined dashboard), and Mathematics chapter catalog with 5-component weighted mastery scoring (`Theory`, `Practice`, `PYQs`, `Revision`, `Test Performance`), distinguishing unknown (`null`) vs zero, and audit logging (`chapter_progress_history`).
4. **Focus Timer (`/app/focus`)**: Pomodoro / Custom / Stopwatch modes with wall-clock persistence, >15m inactivity confirmation prompt, separate `break_records` tracking, muted-by-default chimes, distraction counter, and post-session Review modal.
5. **Tests (`/app/tests`)**: Prominent Quizrr shortcut + manual entry, screenshot/PDF/CSV/Excel report importer with editable preview & duplicate detection, Quick/Detailed Analysis, drafts, JEE Main, and JEE Advanced Paper 1 / Paper 2 / Combined comparisons.
6. **Practice (`/app/practice`)**: Prominent Marks App shortcut + fast form & natural-language command logging for Marks App, Coaching, Books, DPPs, and PYQs with accuracy, difficulty, and Main/Advanced tagging.
7. **Planner (`/app/planner`)** & **Calendar (`/app/calendar`)**: Day / Week (default) / Month views, missed-task rescheduler, recurring tasks, and dedicated Calendar page with one-way `CanonEvent -> Google Calendar` sync + cancellation status.
8. **Backlogs (`/app/backlogs`)**: Explainable deterministic priority scoring across weightage, prerequisite impact, overdue days, confidence gap, and estimated effort.
9. **Mistakes (`/app/mistakes`)**: Categorized mistake notebook with recurring pattern alerts, `mistake_correction_history`, and spaced reattempt resolution workflow.
10. **Analytics (`/app/analytics`)**: Deterministic study, test, practice, and GitHub-style consistency heatmap visualizations.
11. **Reports (`/app/reports`)**: Weekly, Monthly, Overall, and Custom Date-Range reports with Editorial PDF & Compact Analytical PDF print/exports + Groq AI narrative commentary.
12. **Myno AI (`/app/myno`)**: Dedicated AI workspace + floating assistant with editable hybrid memory, multi-turn chat, natural-language action parsing, and auditable action history with Undo.
13. **Shared Workspace (`/app/workspace`)**: Private shared preparation rooms with workspace tasks, goals, chat, files, and member invitations.
14. **Profile (`/app/profile`)** & **Settings (`/app/settings`)**: Appearance (Dark / Light / System), Study Preferences, `myno AI` (personal Gemini BYOK), Integrations & Consents (Google Calendar, Resend Email opt-in, PostHog telemetry opt-in), Notifications & Quiet Hours, Security (TOTP MFA + recovery codes), and Data/Backup/Restore/Sync.

### Supabase Migrations & Edge Functions
- **SQL Migrations (`supabase/migrations/`)**: `202612130001_initial_jee2028_schema.sql`, `202612130002_canonevent_v2_schema.sql`, `202612130003_security_hardening_and_triggers.sql`, and `202612140002_canonevent_complete_platform.sql`.
- **Edge Functions (`supabase/functions/`)**: `auth-access`, `ai-credentials`, `ai-chat`, `groq-insights`, `resend-email`, `calendar`, and `account` (all JWT-verified).

---

## Documentation Guides

| Guide | Purpose |
| --- | --- |
| [SETUP_GUIDE.md](./SETUP_GUIDE.md) | Local development installation & environment checklist |
| [SUPABASE_SETUP.md](./SUPABASE_SETUP.md) | Creating a new Supabase project, SQL migrations, RLS & Edge Functions |
| [GOOGLE_OAUTH_SETUP.md](./GOOGLE_OAUTH_SETUP.md) | Google Cloud OAuth 2.0 setup for Google-only sign-in |
| [GEMINI_SETUP.md](./GEMINI_SETUP.md) | User BYOK Gemini API key encryption & myno AI setup |
| [VERCEL_DEPLOYMENT.md](./VERCEL_DEPLOYMENT.md) | Deploying CanonEvent from GitHub to Vercel |
| [TESTING.md](./TESTING.md) | Running typecheck, lint, unit tests, Playwright E2E, Axe & RLS verification |

---

## Security Rules

- Never commit `.env`, `.env.local`, service-role keys, OAuth client secrets, or `AI_ENCRYPTION_SECRET`.
- Every user-owned PostgreSQL table enforces `auth.uid() = user_id` Row Level Security.
- Gemini API keys live encrypted (AES-GCM) inside `public.user_ai_credentials`, readable only by Edge Functions (`ai-credentials`, `ai-chat`) after verifying JWT authentication.
