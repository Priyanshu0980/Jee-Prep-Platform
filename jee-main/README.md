# CanonEvent — Make every effort count.

**CanonEvent** is a dark-first, offline-first **JEE Main & JEE Advanced 2028** preparation and performance-tracking workspace built with React, TypeScript, Vite, Tailwind CSS, IndexedDB (Dexie), and Supabase.

> Built specifically for serious JEE 2028 aspirants and droppers. Contains **zero Boards or II PUC modules**.

---

## Core Architecture & Modules

### Public Experience
- **Landing Page (`/`)**: Public product showcase with Hero, alternating editorial Feature Showcase, viewport-animated scope metrics, a static **Illustrative product preview**, How It Works, Benefits, 11 FAQs, CTA, and Footer.
- **Google-Only Authentication (`/auth`, `/auth/callback`)**: Clean Supabase PKCE Google OAuth sign-in (`openid email profile`). Google Calendar remains disconnected unless explicitly authorized in Settings.

### Authenticated Workspace (`/app`)
1. **Overview (`/app`)**: Greeting, JEE 2028 countdown, daily study goal, syllabus mastery, upcoming/latest mock score, 7-day trend, priority tasks, spaced revisions due, and contextual `myno AI` insights.
2. **Today (`/app/today`)**: Dedicated daily execution hub combining focus goal ring, persistent timer controls, today's tasks, due revisions/mistakes, daily notes, and rest-day toggle.
3. **Syllabus (`/app/syllabus`)**: Versioned JEE Main & Advanced Physics, Chemistry, and Mathematics chapter catalog with transparent multi-component mastery scoring (never marked mastered by theory alone).
4. **Tests (`/app/tests`)**: Manual entry & analytics for Mathongo Quizrr, offline coaching, and custom tests—supporting Quick Entry, Detailed Analysis, drafts, JEE Main, and JEE Advanced Paper 1 / Paper 2 / Combined comparisons.
5. **Practice (`/app/practice`)**: Fast logging for DPPs, PYQs, modules, and coaching sheets with accuracy, difficulty, and Main/Advanced tagging.
6. **Planner (`/app/planner`)**: Time-blocked daily & weekly planner, recurring tasks, and optional explicit Google Calendar synchronization.
7. **Backlogs (`/app/backlogs`)**: Explainable deterministic priority scoring across weightage, prerequisite impact, overdue days, confidence gap, and estimated effort.
8. **Mistakes (`/app/mistakes`)**: Categorized mistake notebook (Conceptual, Calculation, Formula, etc.) with spaced reattempt scheduling (`needs_review`, `reviewed`, `reattempted_ok`, `reattempted_fail`).
9. **Analytics (`/app/analytics`)**: Deterministic study, test, practice, and GitHub-style consistency heatmap visualizations.
10. **Reports (`/app/reports`)**: **Weekly, Monthly, and Overall Report Cards** separating Direct Measured Data, Deterministic Calculated Metrics, and structured `myno AI` commentary saved offline & in PostgreSQL.
11. **Settings (`/app/settings`)**: Minimal 6-tab settings for Account (Google profile, logout, deletion), Appearance (Dark / AMOLED / Light), Study Preferences, `myno AI` (personal Gemini BYOK), Google Calendar, and Data/Export/Restore/Sync.

### Persistent Cross-Page Tools
- **Focus Player Bar**: Spotify-inspired bottom bar using wall-clock timestamps across navigation, tab inactivity, and browser refreshes.
- **myno AI Floating Assistant**: Contextual bottom-right popup (mobile bottom sheet) aware of your active route and focused subject/chapter, powered strictly by your own server-encrypted Gemini API key.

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
