# CanonEvent Local Setup Guide

Follow this step-by-step guide to run CanonEvent locally before connecting your new Supabase and Vercel projects.

---

## 1. Prerequisites

- **Node.js 20+** and **npm 10+**
- **Git**
- A fresh **Supabase** account/project (see [SUPABASE_SETUP.md](./SUPABASE_SETUP.md))
- A **Google Cloud** OAuth Client ID & Secret for `"Continue with Google"` (see [GOOGLE_OAUTH_SETUP.md](./GOOGLE_OAUTH_SETUP.md))

---

## 2. Install Dependencies

From the project folder (`jee-main`):

```bash
npm install
```

> **Windows PowerShell note**: If execution policy blocks `npm.ps1`, run `npm.cmd install` (or `& "C:\Program Files\nodejs\npm.cmd" install`).

---

## 3. Configure Environment Variables

1. Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

2. Fill in `.env.local` using credentials from your **new** Supabase project:

```env
VITE_SUPABASE_URL=https://your-new-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-new-supabase-publishable-key

# Enable only after Google OAuth is configured in Supabase + Google Cloud:
VITE_GOOGLE_OAUTH_ENABLED=false
VITE_GOOGLE_CALENDAR_ENABLED=false

VITE_APP_NAME=CanonEvent
```

### Important Git Security Note
- Verify `.gitignore` excludes `.env`, `.env.local`, and `.env.*.local`.
- If `.env.local` was ever committed to your Git history previously, rotate any exposed keys in the old/new project dashboard and scrub history before pushing public changes.

---

## 4. Start the Local Development Server

```bash
npm run dev
```

Open `http://localhost:5173`.
- `/` loads the public CanonEvent homepage without login.
- `/auth` renders the Google-only sign-in screen (and honestly reports setup status if `VITE_SUPABASE_URL` or `VITE_GOOGLE_OAUTH_ENABLED` are not ready yet).

---

## 5. Production Readiness Checklist

- [ ] New Supabase project created & all 3 SQL migrations applied ([SUPABASE_SETUP.md](./SUPABASE_SETUP.md))
- [ ] Edge Function secrets set (`AI_ENCRYPTION_SECRET`) & 4 functions deployed
- [ ] Google Cloud OAuth configured & Supabase Google Provider enabled ([GOOGLE_OAUTH_SETUP.md](./GOOGLE_OAUTH_SETUP.md))
- [ ] `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, and Playwright pass ([TESTING.md](./TESTING.md))
- [ ] Vercel connected to GitHub with public `VITE_*` variables set ([VERCEL_DEPLOYMENT.md](./VERCEL_DEPLOYMENT.md))
