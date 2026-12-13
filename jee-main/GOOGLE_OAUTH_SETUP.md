# Google OAuth Setup Guide (Google-Only Sign-In)

CanonEvent uses **Google OAuth only** via Supabase Auth (`PKCE` flow). Basic sign-in requests only identity scopes (`openid email profile`) and **does not grant Google Calendar access**.

---

## 1. Configure Google Cloud Console

1. Open [console.cloud.google.com](https://console.cloud.google.com/) and create/select a project.
2. Go to **APIs & Services -> OAuth consent screen**:
   - Choose **External** (or Internal if testing restricted workspace).
   - App name: `CanonEvent`
   - User support email & developer email: your email.
   - Scopes: add only `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`.
   - If in Testing mode, add your Gmail accounts under **Test users**.
3. Go to **APIs & Services -> Credentials -> Create Credentials -> OAuth client ID**:
   - Application type: **Web application**
   - Authorized JavaScript origins:
     - `http://localhost:5173`
     - `https://your-production-domain.vercel.app`
   - Authorized redirect URIs (from your Supabase project):
     - `https://<your-new-project-ref>.supabase.co/auth/v1/callback`
4. Copy the generated **Client ID** and **Client Secret**.

---

## 2. Enable Google Provider in Supabase Dashboard

1. Open your Supabase project -> **Authentication -> Providers -> Google**.
2. Toggle **Enable Sign in with Google** ON.
3. Paste the **Client ID** and **Client Secret** from Google Cloud Console.
4. Go to **Authentication -> URL Configuration**:
   - **Site URL**: `http://localhost:5173` (update to your Vercel URL when deployed, e.g. `https://canonevent.vercel.app`).
   - **Redirect URLs**: add all allowed callbacks:
     - `http://localhost:5173/auth/callback`
     - `http://127.0.0.1:5173/auth/callback`
     - `https://your-production-domain.vercel.app/auth/callback`

---

## 3. Enable in Frontend Environment

Update `.env.local` (and Vercel Environment Variables):

```env
VITE_GOOGLE_OAUTH_ENABLED=true
```

---

## 4. Optional Separate Google Calendar Integration

If you also want optional Google Calendar sync inside **Settings -> Google Calendar**:
1. Enable **Google Calendar API** in Google Cloud Console.
2. Add redirect URI `https://<your-domain>/calendar/callback` (and `http://localhost:5173/calendar/callback` for local dev).
3. Add `GOOGLE_CALENDAR_CLIENT_ID` and `GOOGLE_CALENDAR_CLIENT_SECRET` to Supabase Edge Function secrets.
4. Set `VITE_GOOGLE_CALENDAR_ENABLED=true` in frontend environment variables.
