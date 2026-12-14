import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ||
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  !supabaseUrl.includes('your-project-ref') &&
  !supabaseUrl.includes('your-new-project-ref') &&
  !supabaseAnonKey.includes('your-supabase') &&
  !supabaseAnonKey.includes('your-new-supabase'),
);

export const isGoogleOAuthFlagged =
  String(import.meta.env.VITE_GOOGLE_OAUTH_ENABLED || 'false').toLowerCase() === 'true';

export const isGoogleCalendarFlagged =
  String(import.meta.env.VITE_GOOGLE_CALENDAR_ENABLED || 'false').toLowerCase() === 'true';

export const isInviteOnlyEnabled =
  String(import.meta.env.VITE_INVITE_ONLY_ENABLED || 'true').toLowerCase() !== 'false';

// Single consistent Supabase client instance across HMR and React StrictMode
const globalHolder = globalThis as unknown as { __canonEventSupabase?: SupabaseClient | null };

function buildSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (globalHolder.__canonEventSupabase) return globalHolder.__canonEventSupabase;

  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      storageKey: 'canonevent-supabase-auth',
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
  });
  globalHolder.__canonEventSupabase = client;
  return client;
}

export const supabase: SupabaseClient | null = buildSupabaseClient();

/**
 * Resolves exact OAuth callback redirect URL for current environment.
 * Guarantees production deployments never redirect to localhost.
 */
export function getAuthRedirectUrl(path = '/auth/callback'): string {
  const configuredSite = (import.meta.env.VITE_SITE_URL as string | undefined)?.trim().replace(/\/$/, '');
  if (typeof window !== 'undefined') {
    const origin = window.location.origin;
    const isLocalOrigin = origin.includes('localhost') || origin.includes('127.0.0.1');
    if (!isLocalOrigin) {
      return `${origin}${path}`;
    }
    if (configuredSite && !configuredSite.includes('localhost') && !configuredSite.includes('127.0.0.1') && import.meta.env.PROD) {
      return `${configuredSite}${path}`;
    }
    return `${origin}${path}`;
  }
  return configuredSite ? `${configuredSite}${path}` : path;
}
