import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { authenticateRequest } from '../_shared/auth.ts';
import { decryptSecret, encryptSecret } from '../_shared/crypto.ts';

const CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/userinfo.email',
].join(' ');

function getGoogleCalendarConfig() {
  const clientId = Deno.env.get('GOOGLE_CALENDAR_CLIENT_ID')?.trim() || '';
  const clientSecret = Deno.env.get('GOOGLE_CALENDAR_CLIENT_SECRET')?.trim() || '';
  return { clientId, clientSecret, configured: Boolean(clientId && clientSecret) };
}

async function getAccessToken(refreshToken: string, clientId: string, clientSecret: string): Promise<string> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data?.error === 'invalid_grant' ? 'TOKEN_EXPIRED' : 'TOKEN_REFRESH_FAILED');
  }
  return data.access_token;
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { user, adminClient } = await authenticateRequest(req);
    const config = getGoogleCalendarConfig();

    if (req.method === 'GET') {
      const { data: conn } = await adminClient
        .from('calendar_connections')
        .select('google_email, selected_calendar_id, selected_calendar_name, sync_study_blocks, sync_tests, sync_revisions, sync_deadlines, last_synced_at, sync_status, last_error')
        .eq('user_id', user.id)
        .maybeSingle();

      const { data: links } = await adminClient
        .from('calendar_event_links')
        .select('local_entity_type, local_entity_id, google_event_id, status, last_synced_at, cancelled_at, last_error')
        .eq('user_id', user.id)
        .order('last_synced_at', { ascending: false })
        .limit(30);

      return jsonResponse({
        providerConfigured: config.configured,
        connected: Boolean(conn),
        connection: conn ?? null,
        syncHistory: links ?? [],
      });
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '');

    if (action === 'auth_url') {
      if (!config.configured) {
        return jsonResponse({
          error: 'Google Calendar OAuth credentials (GOOGLE_CALENDAR_CLIENT_ID / GOOGLE_CALENDAR_CLIENT_SECRET) are not configured in Supabase Edge Function secrets.',
          code: 'CALENDAR_NOT_CONFIGURED',
        }, 503);
      }
      const redirectUri = String(body.redirectUri || '');
      if (!redirectUri) return jsonResponse({ error: 'Missing redirectUri' }, 400);

      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.searchParams.set('client_id', config.clientId);
      url.searchParams.set('redirect_uri', redirectUri);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('scope', CALENDAR_SCOPES);
      url.searchParams.set('access_type', 'offline');
      url.searchParams.set('prompt', 'consent');
      url.searchParams.set('state', 'jee2028-calendar');
      return jsonResponse({ url: url.toString() });
    }

    if (action === 'exchange_code') {
      if (!config.configured) {
        return jsonResponse({ error: 'Google Calendar is not configured.', code: 'CALENDAR_NOT_CONFIGURED' }, 503);
      }
      const code = String(body.code || '');
      const redirectUri = String(body.redirectUri || '');
      if (!code || !redirectUri) return jsonResponse({ error: 'Missing authorization code or redirect URI.' }, 400);

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: config.clientId,
          client_secret: config.clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData.refresh_token) {
        return jsonResponse({ error: 'Failed to obtain Calendar refresh token from Google. Retry consent.' }, 400);
      }

      const infoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const info = infoRes.ok ? await infoRes.json() : {};
      const { ciphertext, iv } = await encryptSecret(tokenData.refresh_token);

      const { error: upsertErr } = await adminClient
        .from('calendar_connections')
        .upsert({
          user_id: user.id,
          google_email: String(info.email || ''),
          encrypted_refresh_token: ciphertext,
          token_iv: iv,
          sync_status: 'connected',
          last_error: null,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' });

      if (upsertErr) throw upsertErr;
      return jsonResponse({ connected: true, google_email: info.email || '' });
    }

    if (action === 'disconnect') {
      await adminClient.from('calendar_event_links').delete().eq('user_id', user.id);
      await adminClient.from('calendar_connections').delete().eq('user_id', user.id);
      return jsonResponse({ connected: false });
    }

    if (action === 'update_preferences') {
      const { error: updErr } = await adminClient
        .from('calendar_connections')
        .update({
          selected_calendar_id: typeof body.selected_calendar_id === 'string' ? body.selected_calendar_id : undefined,
          selected_calendar_name: typeof body.selected_calendar_name === 'string' ? body.selected_calendar_name : undefined,
          sync_study_blocks: typeof body.sync_study_blocks === 'boolean' ? body.sync_study_blocks : undefined,
          sync_tests: typeof body.sync_tests === 'boolean' ? body.sync_tests : undefined,
          sync_revisions: typeof body.sync_revisions === 'boolean' ? body.sync_revisions : undefined,
          sync_deadlines: typeof body.sync_deadlines === 'boolean' ? body.sync_deadlines : undefined,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', user.id);

      if (updErr) throw updErr;
      return jsonResponse({ updated: true });
    }

    // Actions requiring active connection + token
    const { data: conn } = await adminClient
      .from('calendar_connections')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!conn) return jsonResponse({ error: 'Google Calendar is not connected.' }, 400);
    if (!config.configured) return jsonResponse({ error: 'Google Calendar server config missing.' }, 503);

    const refreshToken = await decryptSecret(conn.encrypted_refresh_token, conn.token_iv);
    const accessToken = await getAccessToken(refreshToken, config.clientId, config.clientSecret);

    if (action === 'list_calendars') {
      const listRes = await fetch('https://www.googleapis.com/calendar/v3/users/me/calendarList', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const listData = await listRes.json();
      if (!listRes.ok) return jsonResponse({ error: 'Could not list Google Calendars.' }, 502);
      const calendars = (listData.items ?? []).map((c: { id: string; summary: string; primary?: boolean }) => ({
        id: c.id,
        summary: c.summary,
        primary: Boolean(c.primary),
      }));
      return jsonResponse({ calendars });
    }

    if (action === 'sync_events') {
      const events = Array.isArray(body.events) ? body.events.slice(0, 50) : [];
      const calendarId = encodeURIComponent(conn.selected_calendar_id || 'primary');
      let synced = 0;

      for (const ev of events) {
        const entityType = String(ev.entityType || 'task');
        const entityId = String(ev.entityId || '');
        if (!entityId) continue;

        const { data: existingLink } = await adminClient
          .from('calendar_event_links')
          .select('google_event_id')
          .eq('user_id', user.id)
          .eq('local_entity_type', entityType)
          .eq('local_entity_id', entityId)
          .maybeSingle();

        if ((ev.deleted || ev.cancelled) && existingLink?.google_event_id) {
          // Try marking event cancelled in Google Calendar (Google removes cancelled from primary view or rejects PATCH depending on event type; delete if PATCH fails and preserve internal cancellation history in CanonEvent)
          const cancelRes = await fetch(
            `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events/${encodeURIComponent(existingLink.google_event_id)}`,
            {
              method: 'PATCH',
              headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: 'cancelled' }),
            },
          );
          if (!cancelRes.ok && cancelRes.status !== 404 && cancelRes.status !== 410) {
            await fetch(
              `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events/${encodeURIComponent(existingLink.google_event_id)}`,
              { method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` } },
            );
          }
          await adminClient
            .from('calendar_event_links')
            .update({
              status: 'cancelled',
              cancelled_at: new Date().toISOString(),
              last_synced_at: new Date().toISOString(),
            })
            .eq('user_id', user.id)
            .eq('local_entity_type', entityType)
            .eq('local_entity_id', entityId);
          synced++;
          continue;
        }

        const gEvent = {
          summary: String(ev.title || 'CanonEvent Study Block').slice(0, 200),
          description: String(ev.description || 'One-way sync from CanonEvent (JEE 2028)').slice(0, 1000),
          start: ev.allDay ? { date: ev.date } : { dateTime: ev.startIso, timeZone: ev.timezone || 'Asia/Kolkata' },
          end: ev.allDay ? { date: ev.endDate || ev.date } : { dateTime: ev.endIso, timeZone: ev.timezone || 'Asia/Kolkata' },
        };

        const method = existingLink?.google_event_id ? 'PATCH' : 'POST';
        const url = existingLink?.google_event_id
          ? `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events/${encodeURIComponent(existingLink.google_event_id)}`
          : `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events`;

        const gRes = await fetch(url, {
          method,
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(gEvent),
        });
        if (gRes.ok) {
          const gJson = await gRes.json();
          await adminClient.from('calendar_event_links').upsert({
            user_id: user.id,
            local_entity_type: entityType,
            local_entity_id: entityId,
            google_calendar_id: conn.selected_calendar_id || 'primary',
            google_event_id: gJson.id,
            etag: gJson.etag || null,
            last_synced_at: new Date().toISOString(),
          }, { onConflict: 'user_id,local_entity_type,local_entity_id' });
          synced++;
        }
      }

      await adminClient
        .from('calendar_connections')
        .update({ last_synced_at: new Date().toISOString(), sync_status: 'connected', last_error: null })
        .eq('user_id', user.id);

      return jsonResponse({ synced });
    }

    return jsonResponse({ error: 'Unknown calendar action.' }, 400);
  } catch (err) {
    const code = err instanceof Error ? err.message : 'INTERNAL_ERROR';
    if (code === 'UNAUTHORIZED') return jsonResponse({ error: 'Authentication required.' }, 401);
    if (code === 'TOKEN_EXPIRED') return jsonResponse({ error: 'Google Calendar authorization expired. Reconnect in Settings.', code: 'TOKEN_EXPIRED' }, 401);
    return jsonResponse({ error: 'Calendar integration error.' }, 500);
  }
});
