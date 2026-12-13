import { supabase } from '../lib/supabase/client';
import type { CalendarConnectionStatus } from '../types/domain';

async function callCalendarFn(method: 'GET' | 'POST', body?: Record<string, unknown>) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sign in required.');

  const base = (import.meta.env.VITE_SUPABASE_URL as string).trim().replace(/\/$/, '');
  const res = await fetch(`${base}/functions/v1/calendar`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Calendar error (HTTP ${res.status})`);
  return json;
}

export async function fetchCalendarStatus(): Promise<CalendarConnectionStatus> {
  return (await callCalendarFn('GET')) as CalendarConnectionStatus;
}

export async function getCalendarAuthUrl(redirectUri: string): Promise<string> {
  const res = await callCalendarFn('POST', { action: 'auth_url', redirectUri });
  return String(res.url);
}

export async function exchangeCalendarCode(code: string, redirectUri: string) {
  return callCalendarFn('POST', { action: 'exchange_code', code, redirectUri });
}

export async function listGoogleCalendars(): Promise<Array<{ id: string; summary: string; primary: boolean }>> {
  const res = await callCalendarFn('POST', { action: 'list_calendars' });
  return res.calendars ?? [];
}

export async function updateCalendarPreferences(patch: Record<string, unknown>) {
  return callCalendarFn('POST', { action: 'update_preferences', ...patch });
}

export async function syncCalendarEvents(events: Array<Record<string, unknown>>) {
  return callCalendarFn('POST', { action: 'sync_events', events });
}

export async function disconnectGoogleCalendar() {
  return callCalendarFn('POST', { action: 'disconnect' });
}

export async function deleteUserAccount(confirmation: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sign in required.');
  const base = (import.meta.env.VITE_SUPABASE_URL as string).trim().replace(/\/$/, '');
  const res = await fetch(`${base}/functions/v1/account`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ action: 'delete_account', confirmation }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Account deletion failed (HTTP ${res.status})`);
  return json;
}
