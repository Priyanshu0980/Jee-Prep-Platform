import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { authenticateRequest } from '../_shared/auth.ts';
import { encryptSecret, maskApiKey } from '../_shared/crypto.ts';

const ALLOWED_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
]);

async function validateGeminiKey(apiKey: string, model: string): Promise<{ ok: boolean; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    // Lightweight metadata check without consuming generation tokens
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { 'x-goog-api-key': apiKey },
      signal: controller.signal,
    });
    if (res.ok) return { ok: true };

    let message = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error?.message) message = String(data.error.message);
    } catch {
      // ignore parse failure
    }

    // Never reflect the raw key back in errors
    const sanitized = message.replaceAll(apiKey, '••••').slice(0, 220);
    return { ok: false, error: sanitized };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error && err.name === 'AbortError'
        ? 'Validation request timed out.'
        : 'Could not reach Gemini API for key validation.',
    };
  } finally {
    clearTimeout(timer);
  }
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { user, adminClient } = await authenticateRequest(req);

    if (req.method === 'GET') {
      const { data: cred, error: credErr } = await adminClient
        .from('user_ai_credentials')
        .select('key_hint, selected_model, is_valid, last_validated_at, last_error, allowed_context, updated_at')
        .eq('user_id', user.id)
        .maybeSingle();

      if (credErr) throw credErr;

      const since = new Date(Date.now() - 30 * 86400_000).toISOString();
      const { data: usage } = await adminClient
        .from('ai_usage_logs')
        .select('id, mode, model, prompt_tokens, output_tokens, status, created_at')
        .eq('user_id', user.id)
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(25);

      return jsonResponse({
        configured: Boolean(cred),
        credential: cred ?? null,
        recentUsage: usage ?? [],
        supportedModels: Array.from(ALLOWED_MODELS),
      });
    }

    if (req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
      const requestedModel = typeof body.model === 'string' && ALLOWED_MODELS.has(body.model)
        ? body.model
        : 'gemini-2.5-flash';

      if (!apiKey || apiKey.length < 20 || apiKey.length > 256) {
        return jsonResponse({ error: 'Enter a valid Gemini API key.' }, 400);
      }

      const validation = await validateGeminiKey(apiKey, requestedModel);
      if (!validation.ok) {
        return jsonResponse({
          error: validation.error || 'Gemini rejected this API key.',
          code: 'INVALID_GEMINI_KEY',
        }, 400);
      }

      const { ciphertext, iv } = await encryptSecret(apiKey);
      const hint = maskApiKey(apiKey);
      const now = new Date().toISOString();

      const { error: upsertErr } = await adminClient
        .from('user_ai_credentials')
        .upsert({
          user_id: user.id,
          encrypted_api_key: ciphertext,
          iv,
          key_hint: hint,
          selected_model: requestedModel,
          is_valid: true,
          last_validated_at: now,
          last_error: null,
          updated_at: now,
        }, { onConflict: 'user_id' });

      if (upsertErr) throw upsertErr;

      return jsonResponse({
        configured: true,
        credential: {
          key_hint: hint,
          selected_model: requestedModel,
          is_valid: true,
          last_validated_at: now,
          last_error: null,
        },
      });
    }

    if (req.method === 'PATCH') {
      const body = await req.json().catch(() => ({}));
      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };

      if (typeof body.selected_model === 'string') {
        if (!ALLOWED_MODELS.has(body.selected_model)) {
          return jsonResponse({ error: 'Unsupported Gemini model selected.' }, 400);
        }
        updates.selected_model = body.selected_model;
      }

      if (body.allowed_context && typeof body.allowed_context === 'object') {
        updates.allowed_context = {
          study: Boolean(body.allowed_context.study),
          syllabus: Boolean(body.allowed_context.syllabus),
          tests: Boolean(body.allowed_context.tests),
          practice: Boolean(body.allowed_context.practice),
          mistakes: Boolean(body.allowed_context.mistakes),
          backlog: Boolean(body.allowed_context.backlog),
          planner: Boolean(body.allowed_context.planner),
        };
      }

      const { data: updated, error: patchErr } = await adminClient
        .from('user_ai_credentials')
        .update(updates)
        .eq('user_id', user.id)
        .select('key_hint, selected_model, is_valid, last_validated_at, last_error, allowed_context, updated_at')
        .maybeSingle();

      if (patchErr) throw patchErr;
      return jsonResponse({ credential: updated ?? null });
    }

    if (req.method === 'DELETE') {
      const { error: delErr } = await adminClient
        .from('user_ai_credentials')
        .delete()
        .eq('user_id', user.id);

      if (delErr) throw delErr;
      return jsonResponse({ configured: false, deleted: true });
    }

    return jsonResponse({ error: 'Method not allowed' }, 405);
  } catch (err) {
    const code = err instanceof Error ? err.message : 'INTERNAL_ERROR';
    if (code === 'UNAUTHORIZED') {
      return jsonResponse({ error: 'Authentication required.' }, 401);
    }
    if (code === 'ENCRYPTION_NOT_CONFIGURED') {
      return jsonResponse({
        error: 'Server encryption secret (AI_ENCRYPTION_SECRET) is not configured in Supabase Edge Function secrets.',
        code: 'ENCRYPTION_NOT_CONFIGURED',
      }, 503);
    }
    return jsonResponse({ error: 'Unable to process AI credentials request.' }, 500);
  }
});
