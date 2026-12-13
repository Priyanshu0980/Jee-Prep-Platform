import { supabase } from '../lib/supabase/client';
import type { AiAllowedContext, AiCredentialStatus, AiMode } from '../types/domain';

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
