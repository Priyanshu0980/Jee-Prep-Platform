# Testing & Quality Assurance Guide

CanonEvent includes TypeScript checking, ESLint, unit & integration tests (Vitest + Testing Library + `fake-indexeddb`), production bundling (`vite build` + PWA), and end-to-end multi-viewport browser & accessibility verification (Playwright + `@axe-core/playwright`).

---

## 1. Automated Verification Commands

Run from `jee-main`:

```bash
# TypeScript strict check
npm run typecheck

# ESLint check
npm run lint

# Unit & component tests (Vitest)
npm run test

# Production build & PWA Service Worker generation
npm run build

# End-to-End & Axe accessibility tests across viewports
npx playwright test
```

> **Windows PowerShell tip**: Run `npm.cmd` and `npx.cmd` if `.ps1` script execution is restricted.

---

## 2. Automated Test Coverage

- `src/lib/analytics/calculations.test.ts`: Weighted chapter mastery, JEE Main & JEE Advanced Paper 1/2 test analytics, explainable backlog priority scoring, and Weekly/Monthly/Overall Report Card deterministic calculations.
- `src/lib/validation/schemas.test.ts`: Zod schema validation for onboarding (2028 target), practice log accuracy bounds, mistake categories, and v2 backup envelopes.
- `src/lib/offline/syncEngine.test.ts`: Offline IndexedDB outbox deduplication, multi-user storage isolation, and sign-out local data cleanup.
- `src/hooks/useFocusTimer.test.ts`: Wall-clock persistence across simulated reloads & duplicate session prevention.
- `src/features/landing/LandingPage.test.tsx`: Unauthenticated public homepage rendering, static illustrative preview, FAQ toggles, and absence of Boards/II PUC terms.
- `src/features/auth/AuthPage.test.tsx`: Google-only sign-in verification (no email/password inputs) and honest provider-status error handling.
- `e2e/app.spec.ts`: Live browser tests across Desktop (`1440x900`) and Mobile (`360x800`), verifying 0 horizontal overflow, unauthenticated redirects on `/app`, `/app/reports`, `/app/today`, Google-only `/auth`, non-interactive landing preview, and zero serious/critical Axe WCAG violations.

---

## 3. Manual Multi-User & Supabase RLS Checks (After Configuring Supabase)

1. Run `supabase/tests/rls_multi_user_verification.sql` in Supabase SQL Editor.
2. Sign in with **Google Account A** -> create tasks, a mock test, a Weekly Report Card, and save a Gemini key.
3. Sign out -> sign in with **Google Account B** in the same browser -> verify Account A's records, cached IndexedDB items, and AI credentials are completely invisible to Account B.
4. Disconnect network (Chrome DevTools -> Offline) -> start Focus timer, add a task, log a practice session -> reconnect -> verify `"Offline · X queued"` transitions to `"Synced"` without duplicates.
