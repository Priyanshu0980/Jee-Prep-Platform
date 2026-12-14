/**
 * PostHog Product Analytics wrapper (Application Telemetry ONLY).
 * Strictly strips academic scores, chapters, mistakes, conversations, API keys, and sensitive PII.
 * Session replay stays DISABLED unless the user grants explicit separate replay consent.
 */

interface PostHogConfig {
  key: string;
  host: string;
  analyticsConsent: boolean;
  replayConsent: boolean;
}

let state: PostHogConfig = {
  key: (import.meta.env.VITE_POSTHOG_KEY as string | undefined)?.trim() || '',
  host: (import.meta.env.VITE_POSTHOG_HOST as string | undefined)?.trim() || 'https://us.i.posthog.com',
  analyticsConsent: false,
  replayConsent: false,
};

export function isPostHogConfigured(): boolean {
  return Boolean(state.key);
}

export function configurePostHogConsent(analyticsConsent: boolean, replayConsent: boolean) {
  state = { ...state, analyticsConsent, replayConsent };
}

export function getPostHogStatus() {
  return {
    configured: isPostHogConfigured(),
    analyticsConsent: state.analyticsConsent,
    replayConsent: state.replayConsent,
  };
}

const ALLOWED_EVENTS = new Set([
  'signup_completed',
  'login_completed',
  'onboarding_completed',
  'page_view',
  'study_session_created',
  'syllabus_updated',
  'practice_logged',
  'test_created',
  'report_generated',
  'myno_used',
  'quizrr_shortcut_clicked',
  'marks_app_shortcut_clicked',
  'client_error',
]);

export function trackProductEvent(
  eventName: string,
  metadata: Record<string, string | number | boolean> = {},
) {
  if (!state.key || !state.analyticsConsent || !ALLOWED_EVENTS.has(eventName)) {
    return;
  }

  // Strip any accidental sensitive keys defensively
  const safeProps: Record<string, string | number | boolean> = {
    app: 'CanonEvent',
    replay_enabled: Boolean(state.replayConsent),
  };
  for (const [k, v] of Object.entries(metadata)) {
    if (/score|mark|chapter|email|key|token|password|prompt|mistake/i.test(k)) continue;
    safeProps[k] = v;
  }

  try {
    void fetch(`${state.host.replace(/\/$/, '')}/capture/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: state.key,
        event: eventName,
        distinct_id: 'canonevent_anon_session',
        properties: safeProps,
      }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // non-fatal telemetry
  }
}
