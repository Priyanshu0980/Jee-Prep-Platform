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

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null;

export const isGoogleOAuthFlagged =
  String(import.meta.env.VITE_GOOGLE_OAUTH_ENABLED || 'false').toLowerCase() === 'true';

export const isGoogleCalendarFlagged =
  String(import.meta.env.VITE_GOOGLE_CALENDAR_ENABLED || 'false').toLowerCase() === 'true';

export function getAuthRedirectUrl(path = '/auth/callback'): string {
  if (typeof window === 'undefined') return path;
  return `${window.location.origin}${path}`;
}
