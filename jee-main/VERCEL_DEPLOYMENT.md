# Vercel Deployment Guide

CanonEvent builds cleanly as a static Vite + React SPA (`dist/`) with PWA manifest & Workbox service worker support, paired with `vercel.json` for client-side routing.

---

## 1. Connect GitHub Repository to Vercel

1. Push your updated code to `https://github.com/letharshcode/jee/`.
2. Open [vercel.com/new](https://vercel.com/new) and import the `letharshcode/jee` repository.
3. Configure **Build & Output Settings**:
   - **Framework Preset**: Vite
   - **Root Directory**: Set to `jee-main` if `package.json` resides inside `jee-main/`, otherwise `.` if at repo root.
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`

---

## 2. Configure Vercel Environment Variables

In **Vercel Project Settings -> Environment Variables**, add:

| Variable | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://<your-new-project-ref>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `<your-new-supabase-publishable-key>` |
| `VITE_SITE_URL` | `https://your-production-domain.vercel.app` |
| `VITE_GOOGLE_OAUTH_ENABLED` | `true` (after Google OAuth setup) |
| `VITE_GOOGLE_CALENDAR_ENABLED` | `false` (or `true` if Calendar OAuth configured) |
| `VITE_INVITE_ONLY_ENABLED` | `true` (enforces invite gate + Owner provisioning) |
| `VITE_POSTHOG_KEY` | Optional PostHog public project key (telemetry opt-in, replay off by default) |
| `VITE_POSTHOG_HOST` | `https://us.i.posthog.com` (or `https://eu.i.posthog.com`) |
| `VITE_APP_NAME` | `CanonEvent` |

> Never put `AI_ENCRYPTION_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `OWNER_EMAIL`, `GROQ_API_KEY`, `RESEND_API_KEY`, or OAuth client secrets in Vercel frontend environment variables. Those belong strictly in Supabase Edge Function secrets (`supabase secrets set`).

### Required Supabase Edge Function Secrets
Configure via `supabase secrets set` before invoking backend Edge Functions (`auth-access`, `ai-credentials`, `ai-chat`, `groq-insights`, `resend-email`, `calendar`, `account`):
- `AI_ENCRYPTION_SECRET` (32+ byte secret for Gemini BYOK AES-GCM encryption)
- `OWNER_EMAIL` (initial Owner Google email auto-provisioned on invite-only sign-in)
- `GROQ_API_KEY` (Groq Insights Engine key)
- `RESEND_API_KEY` & `RESEND_FROM_EMAIL` (Resend email notifications)
- `GOOGLE_CALENDAR_CLIENT_ID` & `GOOGLE_CALENDAR_CLIENT_SECRET` (optional Calendar sync)

---

## 3. Update OAuth Redirect URLs After First Deploy

Once Vercel assigns your production URL (e.g., `https://canonevent.vercel.app`):
1. Add `https://canonevent.vercel.app/auth/callback` to **Supabase Dashboard -> Authentication -> URL Configuration -> Redirect URLs**.
2. Set **Site URL** in Supabase Authentication to `https://canonevent.vercel.app` (keep localhost in Redirect URLs for local dev).
3. Add `https://canonevent.vercel.app` to **Authorized JavaScript origins** in Google Cloud Console OAuth credentials.
4. Trigger a redeploy on Vercel if any `VITE_*` variables changed.
