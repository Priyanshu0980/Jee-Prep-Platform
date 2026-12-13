# myno AI & Personal Gemini API Key Setup

**myno AI** is CanonEvent's contextual assistant and Report Card interpreter. Every user supplies their **own personal Gemini API key**—CanonEvent never relies on a shared developer key.

---

## 1. How Students Get a Personal Gemini API Key

1. Visit [aistudio.google.com/apikey](https://aistudio.google.com/apikey) and sign in with your Google account.
2. Click **Create API key** and copy the key (`AIza...`).
3. Inside CanonEvent, open **Settings -> myno AI (Gemini BYOK)**.
4. Paste your key, choose your preferred model, and click **Save & Validate Key**.

---

## 2. Security Guarantees

- Your API key is sent over HTTPS directly to the protected `ai-credentials` Supabase Edge Function.
- The backend verifies your Supabase user JWT, checks key validity via a lightweight Gemini model metadata lookup, encrypts the key with **AES-GCM** using the server-only `AI_ENCRYPTION_SECRET`, and saves only `encrypted_api_key`, `iv`, and a masked `key_hint` in `public.user_ai_credentials`.
- Plaintext keys are **never** stored in `localStorage`, IndexedDB, logs, or frontend state, and client RLS completely blocks direct table reads of `user_ai_credentials`.
- Usage and hourly rate limits (`45 requests/hour`) are isolated per `user_id` via `public.ai_usage_logs`.

---

## 3. Supported Gemini Models

Configured in `supabase/functions/ai-credentials/index.ts`, `supabase/functions/ai-chat/index.ts`, and `src/features/settings/SettingsPage.tsx`:
- `gemini-4-hydrogen` (Default Balanced Workhorse)
- `gemini-3.8-flash` (High Speed)
- `gemini-3.5-flash-lite` (Ultra Fast)
- `gemini-4-neon` (Balanced Frontier)
- `gemini-4-carbon` (Deep Reasoning Frontier)

---

## 4. Data Scope Controls

Inside the floating **myno AI** popup (gear button) and Settings, each student controls whether myno AI receives summaries for:
- Study sessions
- Syllabus progress
- Mock tests
- Practice logs
- Mistake notebook
- Backlogs
- Planner tasks

Every core CanonEvent module works offline and online even without a Gemini key configured.
