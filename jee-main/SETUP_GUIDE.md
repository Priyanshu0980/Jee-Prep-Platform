# Step-by-Step External Configuration Guide

Follow this checklist in order to take your rebuilt **ApexJEE 2028** deployment live.

---

## 1. Supabase Database Migrations & RLS

1. Open your **Supabase Dashboard** -> **SQL Editor**.
2. **Verify Backup First:** Confirm you have your legacy JSON backup saved safely before cleaning up old records.
3. Run [`supabase/migrations/202612130001_initial_jee2028_schema.sql`](supabase/migrations/202612130001_initial_jee2028_schema.sql) in the SQL Editor.
   - This creates all 17 normalized tables, triggers, `mistake-attachments` Storage bucket, and strict Row Level Security (`auth.uid() = user_id`) policies.
4. *(Optional Explicit Legacy Cleanup)* Run [`supabase/migrations/202612130002_legacy_cleanup_and_reset.sql`](supabase/migrations/202612130002_legacy_cleanup_and_reset.sql) to archive `tracker_data` into `legacy_tracker_data_archive` and remove legacy Board/II PUC blobs.
5. *(Recommended Verification)* Run [`supabase/tests/rls_multi_user_verification.sql`](supabase/tests/rls_multi_user_verification.sql) inside a rolled-back transaction to confirm User B cannot read, modify, delete, or spoof User A's records.

---

## 2. Supabase Edge Functions & Secrets (Required for Gemini BYOK, Calendar & Account Deletion)

Install or use the Supabase CLI (`npx supabase`):

```bash
# 1. Login and link your project
npx supabase login
npx supabase link --project-ref <your-project-ref>

# 2. Generate a strong 64-char encryption secret and set Edge Function secrets
npx supabase secrets set AI_ENCRYPTION_SECRET=<64-char-random-hex-secret>

# 3. Deploy all 4 Edge Functions
npx supabase functions deploy ai-credentials
npx supabase functions deploy ai-chat
npx supabase functions deploy calendar
npx supabase functions deploy account
```

*(Note: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically by Supabase inside Edge Functions.)*

---

## 3. Google OAuth Login (Authentication)

1. Go to **Google Cloud Console** -> **APIs & Services** -> **Credentials**.
2. Configure the **OAuth Consent Screen** (External, add your app name, support email, and scopes `email`, `profile`, `openid`).
3. Create **OAuth 2.0 Client ID** -> **Web application**.
4. Under **Authorized redirect URIs**, add your Supabase callback URL:
   `https://<your-project-ref>.supabase.co/auth/v1/callback`
5. Copy the **Client ID** and **Client Secret** into:
   **Supabase Dashboard -> Authentication -> Providers -> Google** (Enable = ON).
6. In **Supabase Dashboard -> Authentication -> URL Configuration**:
   - **Site URL**: `https://<your-vercel-domain>`
   - **Redirect URLs**:
     - `http://localhost:5173/auth/callback`
     - `https://<your-vercel-domain>/auth/callback`
     - `https://*-<your-vercel-scope>.vercel.app/auth/callback` (if using preview branches)
7. Set `VITE_GOOGLE_OAUTH_ENABLED=true` in Vercel Environment Variables and `.env.local`.

---

## 4. Optional Google Calendar Sync

1. In the same Google Cloud project, enable **Google Calendar API** (`APIs & Services -> Library -> Google Calendar API`).
2. Create a Web OAuth Client (or add redirect URIs to your Calendar OAuth client):
   - `http://localhost:5173/calendar/callback`
   - `https://<your-vercel-domain>/calendar/callback`
3. Set the secrets in Supabase Edge Functions:
   ```bash
   npx supabase secrets set GOOGLE_CALENDAR_CLIENT_ID=<your-client-id>
   npx supabase secrets set GOOGLE_CALENDAR_CLIENT_SECRET=<your-client-secret>
   ```
4. Set `VITE_GOOGLE_CALENDAR_ENABLED=true` in Vercel Environment Variables.

---

## 5. Vercel Deployment

1. Import or connect `https://github.com/letharshcode/jee/` in **Vercel**.
2. Build Settings (also configured in `vercel.json`):
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Add **Environment Variables** (Production & Preview):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_GOOGLE_OAUTH_ENABLED` (`true` or `false`)
   - `VITE_GOOGLE_CALENDAR_ENABLED` (`true` or `false`)
   - `VITE_APP_NAME` (`ApexJEE 2028`)
4. Deploy and verify `/`, `/auth`, `/auth/callback`, and `/app`.

---

## 6. How Each Student Adds Their Gemini API Key (BYOK)

1. Visit [Google AI Studio](https://aistudio.google.com/app/apikey) and sign in with a Google account.
2. Click **Create API Key** and copy the key (starts with `AIza...`).
3. Open **ApexJEE 2028 -> Settings -> AI (Gemini BYOK)**.
4. Paste the key, pick a model (e.g., `Gemini 2.5 Flash` or `Gemini 4 Hydrogen`), and click **Validate & Save Key**.
5. The key is validated, encrypted server-side with AES-GCM, and never stored in browser `localStorage`.
