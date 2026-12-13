# ApexJEE 2028 — JEE Main & JEE Advanced Preparation OS

A production-ready, multi-user, offline-first preparation and performance-tracking workspace built specifically for **JEE Main 2028** and **JEE Advanced 2028** aspirants (especially droppers).

> **Legacy Notice:** The previous single-file `JEE 2027` prototype and all Boards / II PUC features were archived safely outside the production build and cleanly removed from this codebase.

---

## Core Features

1. **Public SaaS Landing Page & Interactive Demo Preview (`/`)**
   - Accessible without signing in, featuring an interactive multi-tab preview (Dashboard, Syllabus, Mock Analytics, AI Mentor, Consistency Heatmap) using clearly labelled sample data.
2. **Multi-User Authentication & Onboarding (`/auth`, `/auth/callback`, `/onboarding`)**
   - Email + password signup, sign in, password reset, and email confirmation.
   - Google OAuth (`Continue with Google`) via Supabase Auth PKCE callback.
   - Isolated per-user Supabase PostgreSQL data protected by strict Row Level Security (RLS) + user-partitioned local IndexedDB.
3. **Core Preparation Modules (`/app/*`)**
   - **Dashboard**: Real-time computed KPIs, 7-day study trend, subject mastery, priority tasks, spaced mistake reattempts due, and deterministic preparation insight.
   - **Persistent Focus Player**: Spotify-inspired bottom focus bar + full timer view (Stopwatch, Pomodoro, Custom, Manual entry). Uses wall-clock timestamps and IndexedDB snapshots so elapsed time stays accurate across route navigation, tab sleep, screen lock, reload, and offline usage.
   - **Syllabus Tracker**: Physics, Chemistry, Mathematics (`NTA-JEE-2025-v1` editable & importable catalog). Tracks Theory, Lectures, Notes, Examples, Practice, DPP, PYQ, Main/Adv Practice, R1–R3, Chapter Tests, Accuracy, Confidence, Weakness, Priority, and Topic checkpoints with a transparent configurable mastery formula.
   - **Mock Tests & Analytics**: Manual entry (Quick & Detailed modes + Drafts) for Quizrr, Offline Coaching, Other Test Series, and Custom tests. Dedicated Paper 1, Paper 2, and Combined analytics for JEE Advanced; separate Main vs Advanced trend & comparison charts; never fabricates ranks or percentiles.
   - **Practice Log**: Fast DPP/PYQ/Module/Coaching logging with weekly & monthly summaries and chapter accuracy rankings.
   - **Mistake Notebook**: 8 error categories, image attachments (Supabase Storage `mistake-attachments`), spaced-revision scheduling, and flashcard review mode.
   - **Backlog Manager**: 7 backlog types with explainable deterministic priority scoring + manual override + one-click scheduling.
   - **Smart Study Planner**: Daily & Weekly views, drag-and-drop reordering, recurring tasks, and approval-gated plan suggestions.
   - **Analytics & Consistency**: 26-week GitHub-inspired heatmap, Main/Adv readiness, and optional hideable Sleep & Routine log.
   - **Built-in Gemini AI Mentor (BYOK)**: Each student provides their own Gemini API key encrypted server-side (AES-GCM) inside Supabase Edge Functions (`ai-credentials`, `ai-chat`). Supports JEE Mentor, Test Analyst, Study Planner (approval-first), and Doubt Assistant (multimodal image support) with SSE streaming and cancellation.
   - **Optional Google Calendar Integration**: Separate OAuth consent via `calendar` Edge Function with idempotent event syncing.
   - **Offline-First & PWA**: Dexie IndexedDB + idempotent outbox + conflict detection/resolution + Workbox service worker + JSON/CSV export & validated backup restore.

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite, React Router v7, Tailwind CSS v4, Lucide Icons, Framer Motion, Recharts, TanStack Query, Zustand, Zod
- **Offline & PWA**: Dexie (IndexedDB), `vite-plugin-pwa` (Workbox)
- **Backend**: Supabase Auth, Supabase PostgreSQL + Row Level Security, Supabase Storage, Supabase Edge Functions (Deno)
- **Testing**: Vitest, React Testing Library, `fake-indexeddb`, Playwright, `@axe-core/playwright`, TypeScript, ESLint

---

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# Edit .env.local with your Supabase URL and Anon/Publishable key

# 3. Start dev server
npm run dev

# 4. Run full verification suite
npm run typecheck
npm run lint
npm run test
npm run build
```

---

## Environment Variables

See [`.env.example`](.env.example):

- `VITE_SUPABASE_URL` — Public Supabase project URL
- `VITE_SUPABASE_ANON_KEY` — Public Supabase publishable / anon key
- `VITE_GOOGLE_OAUTH_ENABLED` — Set to `"true"` after configuring Google OAuth in Supabase
- `VITE_GOOGLE_CALENDAR_ENABLED` — Set to `"true"` after configuring Google Calendar Edge Function secrets

**Server-side Supabase Edge Function Secrets (NEVER prefix with `VITE_` or commit to Git):**
- `AI_ENCRYPTION_SECRET` — Random 64+ character secret for AES-256-GCM encryption of user Gemini keys & Calendar tokens
- `GOOGLE_CALENDAR_CLIENT_ID` — Google Cloud Web OAuth Client ID for Calendar sync
- `GOOGLE_CALENDAR_CLIENT_SECRET` — Google Cloud Web OAuth Client Secret for Calendar sync

---

## External Setup Checklist (Supabase, Google OAuth, Google Calendar, Vercel)

See [SETUP_GUIDE.md](SETUP_GUIDE.md) for non-expert step-by-step instructions covering:
1. Applying SQL migrations (`supabase/migrations/202612130001_initial_jee2028_schema.sql` and `202612130002_legacy_cleanup_and_reset.sql`)
2. Running the RLS multi-user verification test (`supabase/tests/rls_multi_user_verification.sql`)
3. Deploying Edge Functions (`ai-credentials`, `ai-chat`, `calendar`, `account`) and setting secrets
4. Configuring Google OAuth Login in Supabase Auth
5. Configuring optional Google Calendar OAuth in Google Cloud
6. Setting up Vercel Production & Preview deployments
7. How individual students create and add their personal Gemini API key
