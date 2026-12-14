import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { authenticateRequest } from '../_shared/auth.ts';

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { user, adminClient } = await authenticateRequest(req);
    const resendKey = Deno.env.get('RESEND_API_KEY')?.trim() || '';
    const fromEmail = Deno.env.get('RESEND_FROM_EMAIL')?.trim() || 'CanonEvent <onboarding@resend.dev>';

    if (req.method === 'GET') {
      const { data: logs } = await adminClient
        .from('email_delivery_logs')
        .select('id, category, status, created_at, error_message')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(15);

      return jsonResponse({
        configured: Boolean(resendKey),
        recentDeliveries: logs ?? [],
      });
    }

    if (req.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed' }, 405);
    }

    if (!resendKey) {
      return jsonResponse({
        configured: false,
        error: 'RESEND_API_KEY is not configured in Supabase Edge Function secrets.',
        code: 'RESEND_NOT_CONFIGURED',
      }, 503);
    }

    const body = await req.json().catch(() => ({}));
    const category = String(body.category || 'reminder');
    const toEmail = String(body.toEmail || user.email || '').trim();
    const subject = String(body.subject || 'CanonEvent Preparation Update').slice(0, 140);
    const html = String(body.html || '<p>CanonEvent update.</p>').slice(0, 20000);
    const dedupKey = body.dedupKey ? String(body.dedupKey) : null;

    if (!toEmail) {
      return jsonResponse({ error: 'Recipient email address unavailable.' }, 400);
    }

    // Check user opt-in preferences for optional categories
    if (category !== 'security' && category !== 'workspace_invite') {
      const { data: prefs } = await adminClient
        .from('integration_settings')
        .select('resend_emails_enabled')
        .eq('user_id', user.id)
        .maybeSingle();

      if (prefs && !prefs.resend_emails_enabled) {
        return jsonResponse({ skipped: true, reason: 'Email notifications are opted out in Settings.' });
      }
    }

    // Duplicate prevention
    if (dedupKey) {
      const { data: existing } = await adminClient
        .from('email_delivery_logs')
        .select('id')
        .eq('user_id', user.id)
        .eq('dedup_key', dedupKey)
        .eq('status', 'sent')
        .maybeSingle();
      if (existing) {
        return jsonResponse({ skipped: true, reason: 'Duplicate email suppressed by dedupKey.' });
      }
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject,
        html,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      await adminClient.from('email_delivery_logs').insert({
        user_id: user.id,
        category,
        dedup_key: dedupKey,
        status: 'failed',
        error_message: String(data?.message || `HTTP ${res.status}`),
      });
      return jsonResponse({ error: data?.message || 'Resend delivery failed.' }, 502);
    }

    await adminClient.from('email_delivery_logs').insert({
      user_id: user.id,
      category,
      dedup_key: dedupKey,
      status: 'sent',
      provider_message_id: String(data?.id || ''),
    });

    return jsonResponse({ sent: true, id: data?.id });
  } catch (err) {
    const code = err instanceof Error ? err.message : 'INTERNAL_ERROR';
    if (code === 'UNAUTHORIZED') {
      return jsonResponse({ error: 'Authentication required.' }, 401);
    }
    return jsonResponse({ error: 'Resend email request failed.' }, 500);
  }
});
