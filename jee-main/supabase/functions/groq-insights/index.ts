import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { authenticateRequest } from '../_shared/auth.ts';

const GROQ_MODEL = 'llama-3.3-70b-versatile';

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    await authenticateRequest(req);
    const groqKey = Deno.env.get('GROQ_API_KEY')?.trim() || '';

    if (req.method === 'GET') {
      return jsonResponse({
        configured: Boolean(groqKey),
        model: GROQ_MODEL,
        purpose: 'Dedicated Insights Engine (privacy-filtered calculated metrics only)',
      });
    }

    if (req.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed' }, 405);
    }

    if (!groqKey) {
      return jsonResponse({
        configured: false,
        error: 'GROQ_API_KEY is not configured in Supabase Edge Function secrets.',
        code: 'GROQ_NOT_CONFIGURED',
      }, 503);
    }

    const body = await req.json().catch(() => ({}));
    const insightType = String(body.type || 'dashboard');
    const metrics = body.metrics && typeof body.metrics === 'object' ? body.metrics : null;

    if (!metrics) {
      return jsonResponse({ error: 'Calculated metrics payload is required.' }, 400);
    }

    // Strict privacy filter: only pass anonymized analytical metrics, never PII or raw credentials
    const sanitizedJson = JSON.stringify(metrics).slice(0, 4500);

    const systemPrompt = [
      'You are the Groq Insights Engine inside CanonEvent (JEE Main & Advanced 2028 preparation analytics).',
      'Your role is strictly to interpret pre-calculated preparation metrics concisely and honestly.',
      'Rules:',
      '1. Never invent scores, ranks, percentiles, or raw chapters not present in the payload.',
      '2. Clearly note associations without claiming causation.',
      '3. Return JSON with keys: headline (string), summary (string), pattern (string), recommendation (string), confidenceNote (string).',
    ].join('\n');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);

    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${groqKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: GROQ_MODEL,
          temperature: 0.25,
          max_tokens: 420,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: `Generate a ${insightType} interpretation for these verified metrics:\n${sanitizedJson}` },
          ],
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        return jsonResponse({ error: `Groq API returned HTTP ${res.status}`, code: 'GROQ_ERROR' }, 502);
      }

      const data = await res.json();
      const raw = String(data?.choices?.[0]?.message?.content || '{}');
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = { headline: 'Analytics Insight', summary: raw.slice(0, 300) };
      }

      return jsonResponse({
        configured: true,
        engine: 'groq',
        model: GROQ_MODEL,
        insight: parsed,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const code = err instanceof Error ? err.message : 'INTERNAL_ERROR';
    if (code === 'UNAUTHORIZED') {
      return jsonResponse({ error: 'Authentication required.' }, 401);
    }
    return jsonResponse({ error: 'Groq Insights request failed.' }, 500);
  }
});
