import { supabase } from '../lib/supabase/client';
import type { AiAllowedContext, AiCredentialStatus, AiMode, ReportCardAiAnalysis } from '../types/domain';

async function getAccessToken(): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Please sign in first.');
  return token;
}

function getFunctionUrl(name: string): string {
  const base = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/$/, '');
  if (!base) throw new Error('Supabase URL is not configured.');
  return `${base}/functions/v1/${name}`;
}

export async function fetchAiCredentialStatus(): Promise<AiCredentialStatus> {
  const token = await getAccessToken();
  const res = await fetch(getFunctionUrl('ai-credentials'), {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data as AiCredentialStatus;
}

export async function saveGeminiApiKey(apiKey: string, model: string): Promise<AiCredentialStatus> {
  const token = await getAccessToken();
  const res = await fetch(getFunctionUrl('ai-credentials'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ apiKey, model }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data as AiCredentialStatus;
}

export async function updateAiPreferences(patch: {
  selected_model?: string;
  allowed_context?: AiAllowedContext;
}): Promise<void> {
  const token = await getAccessToken();
  const res = await fetch(getFunctionUrl('ai-credentials'), {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
}

export async function deleteGeminiApiKey(): Promise<void> {
  const token = await getAccessToken();
  const res = await fetch(getFunctionUrl('ai-credentials'), {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
}

export async function streamAiChat(params: {
  mode: AiMode;
  messages: Array<{ role: 'user' | 'model'; text: string }>;
  contextSummary: string;
  allowedSections: string[];
  imageBase64?: string | null;
  imageMimeType?: string | null;
  signal?: AbortSignal;
  onChunk: (accumulatedText: string) => void;
}): Promise<string> {
  const token = await getAccessToken();
  const res = await fetch(getFunctionUrl('ai-chat'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      mode: params.mode,
      messages: params.messages,
      contextSummary: params.contextSummary,
      allowedSections: params.allowedSections,
      imageBase64: params.imageBase64 ?? null,
      imageMimeType: params.imageMimeType ?? null,
      stream: true,
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `AI request failed (HTTP ${res.status})`);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error('Streaming is not supported by this browser.');

  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr || jsonStr === '[DONE]') continue;
      try {
        const parsed = JSON.parse(jsonStr);
        const parts = parsed?.candidates?.[0]?.content?.parts ?? [];
        const chunkText = parts.map((p: { text?: string }) => p.text ?? '').join('');
        if (chunkText) {
          accumulated += chunkText;
          params.onChunk(accumulated);
        }
      } catch {
        // Ignore partial SSE JSON lines
      }
    }
  }

  return accumulated;
}

export async function requestStructuredAiReport(params: {
  mode: 'weekly_report' | 'monthly_report' | 'overall_report';
  contextSummary: string;
  allowedSections: string[];
  prompt: string;
  signal?: AbortSignal;
}): Promise<{ analysis: ReportCardAiAnalysis; model: string }> {
  const token = await getAccessToken();
  const res = await fetch(getFunctionUrl('ai-chat'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      mode: params.mode,
      messages: [{ role: 'user', text: params.prompt }],
      contextSummary: params.contextSummary,
      allowedSections: params.allowedSections,
      stream: false,
    }),
    signal: params.signal,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `AI report request failed (HTTP ${res.status})`);
  }

  const rawText = String(data.text || '').trim();
  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  let parsed: Partial<ReportCardAiAnalysis> & {
    nextWeekPriorities?: string[];
    nextPeriodStrategy?: string[];
    strategicOutlook?: string[];
  } = {};

  try {
    parsed = JSON.parse(cleaned);
  } catch {
    parsed = {
      bestAchievement: 'Generated narrative summary from available verified metrics.',
      strongestSubject: 'See calculated breakdown',
      weakestSubject: 'See calculated breakdown',
      weakestChapters: [],
      mostImportantIssue: cleaned.slice(0, 260) || 'Review quantitative metrics above.',
      consistencyAssessment: 'Derived from recorded active study days.',
      recommendations: ['Schedule targeted revision for your lowest-accuracy chapters.', 'Review due mistakes before your next mock.', 'Maintain balanced PCM study allocation.'],
      nextPeriodPriorities: ['Complete overdue revisions', 'Log detailed test analysis'],
    };
  }

  const nextPriorities =
    parsed.nextPeriodPriorities ||
    parsed.nextWeekPriorities ||
    parsed.nextPeriodStrategy ||
    parsed.strategicOutlook ||
    [];

  return {
    model: String(data.model || 'gemini-4-hydrogen'),
    analysis: {
      bestAchievement: String(parsed.bestAchievement || 'Steady execution maintained in tracked modules.'),
      strongestSubject: String(parsed.strongestSubject || 'See calculated subject data'),
      weakestSubject: String(parsed.weakestSubject || 'See calculated subject data'),
      weakestChapters: Array.isArray(parsed.weakestChapters) ? parsed.weakestChapters.map(String) : [],
      mostImportantIssue: String(parsed.mostImportantIssue || 'Keep logging tests and mistakes for sharper diagnostics.'),
      consistencyAssessment: String(parsed.consistencyAssessment || 'Calculated strictly from recorded daily study sessions.'),
      recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations.map(String).slice(0, 5) : [],
      nextPeriodPriorities: Array.isArray(nextPriorities) ? nextPriorities.map(String).slice(0, 5) : [],
    },
  };
}
