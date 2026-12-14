import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { authenticateRequest } from '../_shared/auth.ts';
import { decryptSecret } from '../_shared/crypto.ts';

type AiMode =
  | 'mentor'
  | 'test_analyst'
  | 'planner'
  | 'doubt'
  | 'weekly_report'
  | 'monthly_report'
  | 'overall_report'
  | 'action_parse'
  | 'test_import_extract';

const VALID_MODES = new Set<AiMode>([
  'mentor',
  'test_analyst',
  'planner',
  'doubt',
  'weekly_report',
  'monthly_report',
  'overall_report',
  'action_parse',
  'test_import_extract',
]);
const FALLBACK_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-4-neon',
  'gemini-4-carbon',
];
const RATE_LIMIT_PER_HOUR = 45;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeMessage(msg: string, secretKey: string): string {
  return msg.replaceAll(secretKey, '••••').slice(0, 260);
}

function buildSystemInstruction(mode: AiMode, contextSummary: string, allowedSections: string[]): string {
  const modePrompt: Record<AiMode, string> = {
    mentor:
      'You are myno AI, the CanonEvent JEE Main 2028 & JEE Advanced 2028 Mentor. Diagnose preparation bottlenecks from verified data, suggest concrete chapters, target question counts, and spaced-revision intervals.',
    test_analyst:
      'You are myno AI (Test Analyst mode in CanonEvent). Analyze mock test scores, accuracy, attempt rate, and subject breakdown. Never compare Main and Advanced raw scores directly without noting marking scheme differences. Never fabricate ranks or percentiles.',
    planner:
      'You are myno AI (Study Planner mode in CanonEvent). Propose structured daily or weekly study blocks with realistic durations. Always present proposed tasks as suggestions for the student to review and approve—never claim you already modified their schedule.',
    doubt:
      'You are myno AI (Doubt Assistant mode in CanonEvent) for Physics, Chemistry, and Mathematics (JEE Main & Advanced). Give clear step-by-step conceptual explanations, key formulas, and common pitfalls.',
    weekly_report:
      'You are myno AI generating a structured Weekly Report Card commentary for CanonEvent. Interpret the deterministically calculated weekly study, practice, test, syllabus, backlog, and mistake metrics. Return concise JSON with keys: bestAchievement, strongestSubject, weakestSubject, weakestChapters (string[]), mostImportantIssue, consistencyAssessment, recommendations (string[3]), nextWeekPriorities (string[3]).',
    monthly_report:
      'You are myno AI generating a structured Monthly Report Card commentary for CanonEvent. Interpret the deterministic monthly preparation summary and month-over-month deltas. Return concise JSON with keys: bestAchievement, strongestSubject, weakestSubject, weakestChapters (string[]), mostImportantIssue, consistencyAssessment, recommendations (string[3]), nextPeriodStrategy (string[3]).',
    overall_report:
      'You are myno AI generating an Overall Long-Term Preparation Assessment for CanonEvent. Never invent rank predictions or guarantee exam scores. Interpret only verified long-term trends. Return concise JSON with keys: bestAchievement, strongestSubject, weakestSubject, weakestChapters (string[]), mostImportantIssue, consistencyAssessment, recommendations (string[3]), strategicOutlook (string[3]).',
    action_parse:
      'You are Myno AI Command Parser for CanonEvent. Extract structured intent from the user command. Return strict JSON with keys: action ("log_study" | "log_practice" | "mark_syllabus" | "add_task" | "reschedule_missed" | "change_target" | "schedule_revision" | "undo_last" | "chat_only"), requiresConfirmation (boolean — true for target changes, bulk reschedules, deletions, or security changes), summary (string), payload (object with extracted validated fields like subject, chapter, durationMinutes, attempted, correct, incorrect, skipped, title, priority, hours, date).',
    test_import_extract:
      'You are Myno AI Test Report Extractor for CanonEvent. Extract available mock test metrics from the supplied screenshot, PDF text, or CSV snippet WITHOUT inventing missing values (use null for unknown fields). Return strict JSON with keys: name (string), source ("Quizrr"|"Offline Coaching"|"Other Test Series"|"Custom"), exam_type ("JEE Main"|"JEE Advanced"), test_date (YYYY-MM-DD or null), max_marks (number or null), marks_obtained (number or null), user_percentile (number or null), user_rank (number or null), subject_results ({Physics?,Chemistry?,Mathematics?}: {marks,correct,incorrect,unattempted}), warnings (string[]).',
  };

  return [
    modePrompt[mode],
    'STRICT GROUNDING RULES:',
    '1. Distinguish clearly between: (a) Measured Recorded Data, (b) Calculated Metrics, and (c) AI Interpretations / Recommendations.',
    '2. Use ONLY the verified tracker context provided below for any claims about the student’s scores, study hours, syllabus, mistakes, or backlogs. If a field is missing, state that it has not been logged yet.',
    '3. Keep responses concise, structured, and actionable.',
    `Authorized context sections: ${allowedSections.length ? allowedSections.join(', ') : 'none'}.`,
    '',
    '--- VERIFIED TRACKER CONTEXT ---',
    contextSummary || 'No tracker context enabled by user.',
  ].join('\n');
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  maxRetries = 2,
): Promise<Response> {
  let attempt = 0;
  let lastResponse: Response | null = null;
  while (attempt <= maxRetries) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35000);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      if (res.ok || (res.status !== 429 && res.status !== 503)) {
        return res;
      }
      lastResponse = res;
    } finally {
      clearTimeout(timeout);
    }
    attempt++;
    if (attempt <= maxRetries) {
      await sleep(500 * Math.pow(2, attempt));
    }
  }
  return lastResponse!;
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const { user, adminClient } = await authenticateRequest(req);
    const body = await req.json().catch(() => ({}));

    const mode: AiMode = VALID_MODES.has(body.mode) ? body.mode : 'mentor';
    const messages = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
    const contextSummary = typeof body.contextSummary === 'string' ? body.contextSummary.slice(0, 6000) : '';
    const allowedSections = Array.isArray(body.allowedSections)
      ? body.allowedSections.filter((s: unknown): s is string => typeof s === 'string').slice(0, 10)
      : [];
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : null;
    const imageMimeType = typeof body.imageMimeType === 'string' ? body.imageMimeType : 'image/png';
    const wantStream = body.stream !== false;

    if (!messages.length) {
      return jsonResponse({ error: 'At least one message is required.' }, 400);
    }

    // Per-user hourly rate limit
    const hourAgo = new Date(Date.now() - 3600_000).toISOString();
    const { count: recentCount } = await adminClient
      .from('ai_usage_logs')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('created_at', hourAgo);

    if ((recentCount ?? 0) >= RATE_LIMIT_PER_HOUR) {
      return jsonResponse({
        error: `Hourly AI limit (${RATE_LIMIT_PER_HOUR} requests/hour) reached. Try again shortly.`,
        code: 'RATE_LIMITED',
      }, 429);
    }

    const { data: cred, error: credErr } = await adminClient
      .from('user_ai_credentials')
      .select('encrypted_api_key, iv, selected_model')
      .eq('user_id', user.id)
      .maybeSingle();

    if (credErr) throw credErr;
    if (!cred) {
      return jsonResponse({
        error: 'No Gemini API key configured for your account. Add your personal key in Settings -> AI.',
        code: 'NO_API_KEY',
      }, 400);
    }

    const apiKey = await decryptSecret(cred.encrypted_api_key, cred.iv);
    const preferredModel = cred.selected_model || 'gemini-4-hydrogen';
    const candidateModels = [preferredModel, ...FALLBACK_MODELS.filter((m) => m !== preferredModel)];
    const isReportMode =
      mode === 'weekly_report' ||
      mode === 'monthly_report' ||
      mode === 'overall_report' ||
      mode === 'action_parse' ||
      mode === 'test_import_extract';

    const contents = messages.map((m: { role?: string; text?: string }, idx: number) => {
      const parts: Array<Record<string, unknown>> = [{ text: String(m.text ?? '').slice(0, 6000) }];
      if (idx === messages.length - 1 && m.role === 'user' && imageBase64 && (mode === 'doubt' || mode === 'test_import_extract')) {
        parts.push({
          inlineData: {
            mimeType: imageMimeType,
            data: imageBase64,
          },
        });
      }
      return {
        role: m.role === 'model' ? 'model' : 'user',
        parts,
      };
    });

    const payload = {
      systemInstruction: {
        parts: [{ text: buildSystemInstruction(mode, contextSummary, allowedSections) }],
      },
      contents,
      generationConfig: {
        temperature: mode === 'doubt' || isReportMode ? 0.3 : 0.5,
        maxOutputTokens: 2048,
        ...(isReportMode && !wantStream ? { responseMimeType: 'application/json' } : {}),
      },
    };

    let upstreamRes: Response | null = null;
    let usedModel = preferredModel;

    for (const model of candidateModels) {
      usedModel = model;
      const endpoint = wantStream
        ? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`
        : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

      upstreamRes = await fetchWithRetry(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(payload),
      });

      if (upstreamRes.ok) break;
      // Only fall back to another model on 404/400 model-not-found or transient 503
      if (upstreamRes.status !== 404 && upstreamRes.status !== 503) break;
    }

    if (!upstreamRes || !upstreamRes.ok) {
      let errMsg = `Gemini API returned HTTP ${upstreamRes?.status ?? 500}`;
      try {
        const errJson = await upstreamRes?.json();
        if (errJson?.error?.message) errMsg = String(errJson.error.message);
      } catch {
        // ignore
      }
      const safeErr = sanitizeMessage(errMsg, apiKey);

      await adminClient.from('ai_usage_logs').insert({
        user_id: user.id,
        mode,
        model: usedModel,
        status: 'error',
        error_code: String(upstreamRes?.status ?? 500),
        context_sections: allowedSections,
      });

      return jsonResponse({ error: safeErr, code: 'GEMINI_ERROR' }, upstreamRes?.status || 502);
    }

    if (!wantStream) {
      const data = await upstreamRes.json();
      const text = (data?.candidates?.[0]?.content?.parts ?? [])
        .map((p: { text?: string }) => p.text ?? '')
        .join('');
      const usageMeta = data?.usageMetadata ?? {};

      await adminClient.from('ai_usage_logs').insert({
        user_id: user.id,
        mode,
        model: usedModel,
        prompt_tokens: Number(usageMeta.promptTokenCount ?? 0),
        output_tokens: Number(usageMeta.candidatesTokenCount ?? 0),
        status: 'ok',
        context_sections: allowedSections,
      });

      return jsonResponse({ text, model: usedModel });
    }

    // Stream SSE back to client and record usage on stream completion
    const reader = upstreamRes.body!.getReader();
    const decoder = new TextDecoder();
    let promptTokens = 0;
    let outputTokens = 0;

    const stream = new ReadableStream({
      async start(controller) {
        let buffer = '';
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            controller.enqueue(value);
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';
            for (const line of lines) {
              if (line.startsWith('data:')) {
                try {
                  const parsed = JSON.parse(line.slice(5));
                  if (parsed?.usageMetadata) {
                    promptTokens = Number(parsed.usageMetadata.promptTokenCount ?? promptTokens);
                    outputTokens = Number(parsed.usageMetadata.candidatesTokenCount ?? outputTokens);
                  }
                } catch {
                  // ignore partial chunks
                }
              }
            }
          }
          await adminClient.from('ai_usage_logs').insert({
            user_id: user.id,
            mode,
            model: usedModel,
            prompt_tokens: promptTokens,
            output_tokens: outputTokens,
            status: 'ok',
            context_sections: allowedSections,
          });
          controller.close();
        } catch (err) {
          controller.error(err);
        }
      },
      cancel() {
        reader.cancel().catch(() => {});
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
      },
    });
  } catch (err) {
    const code = err instanceof Error ? err.message : 'INTERNAL_ERROR';
    if (code === 'UNAUTHORIZED') {
      return jsonResponse({ error: 'Authentication required.' }, 401);
    }
    if (code === 'ENCRYPTION_NOT_CONFIGURED') {
      return jsonResponse({
        error: 'Server encryption secret (AI_ENCRYPTION_SECRET) is not configured.',
        code: 'ENCRYPTION_NOT_CONFIGURED',
      }, 503);
    }
    return jsonResponse({ error: 'AI Mentor request failed.' }, 500);
  }
});
