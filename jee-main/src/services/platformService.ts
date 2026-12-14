import { supabase } from '../lib/supabase/client';
import { db } from '../lib/offline/db';
import { mutateLocalAndEnqueue } from '../lib/offline/syncEngine';
import type { AiActionLogItem, SyncEntityTable } from '../types/domain';

async function getAccessToken(): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Authentication required.');
  return token;
}

function getFnUrl(fnName: string): string {
  const base = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/$/, '');
  if (!base) throw new Error('Supabase URL is not configured.');
  return `${base}/functions/v1/${fnName}`;
}

// ---------------------------------------------------------------------------
// INVITE-ONLY REGISTRATION & OWNER PROVISIONING
// ---------------------------------------------------------------------------
export interface AccessGrantStatus {
  allowed: boolean;
  role: 'owner' | 'admin' | 'member' | null;
  email: string;
  bootstrapOwnerAvailable: boolean;
  grants?: Array<{
    id: string;
    email: string;
    role: string;
    invite_code: string | null;
    expires_at: string | null;
    accepted_at: string | null;
    revoked_at: string | null;
    created_at: string;
  }>;
}

export async function checkAccessGrant(): Promise<AccessGrantStatus> {
  const token = await getAccessToken();
  const res = await fetch(getFnUrl('auth-access'), {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data as AccessGrantStatus;
}

export async function claimInitialOwner(): Promise<{ allowed: boolean; role: string }> {
  const token = await getAccessToken();
  const res = await fetch(getFnUrl('auth-access'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'claim_owner' }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export async function claimInviteCode(inviteCode: string): Promise<{ allowed: boolean; role: string }> {
  const token = await getAccessToken();
  const res = await fetch(getFnUrl('auth-access'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'claim_invite', inviteCode }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export async function createAccessInvite(email: string, role: 'admin' | 'member' = 'member', expiresDays = 14) {
  const token = await getAccessToken();
  const res = await fetch(getFnUrl('auth-access'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'create_invite', email, role, expiresDays }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export async function revokeAccessInvite(grantId: string) {
  const token = await getAccessToken();
  const res = await fetch(getFnUrl('auth-access'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'revoke_invite', grantId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

// ---------------------------------------------------------------------------
// GROQ — DEDICATED AI INSIGHTS ENGINE (Privacy-filtered metrics only)
// ---------------------------------------------------------------------------
export interface GroqInsightResult {
  configured: boolean;
  engine?: string;
  model?: string;
  insight?: {
    headline?: string;
    summary?: string;
    pattern?: string;
    recommendation?: string;
    confidenceNote?: string;
  };
}

export async function fetchGroqEngineStatus(): Promise<{ configured: boolean; model: string }> {
  const token = await getAccessToken();
  const res = await fetch(getFnUrl('groq-insights'), {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export async function generateGroqInsight(
  type: 'dashboard' | 'weekly_report' | 'monthly_report' | 'overall_report' | 'workspace',
  metrics: Record<string, unknown>,
): Promise<GroqInsightResult> {
  const token = await getAccessToken();
  const res = await fetch(getFnUrl('groq-insights'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, metrics }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 503 && data.code === 'GROQ_NOT_CONFIGURED') {
      return { configured: false };
    }
    throw new Error(data.error || `Groq HTTP ${res.status}`);
  }
  return data as GroqInsightResult;
}

// ---------------------------------------------------------------------------
// RESEND — OPTIONAL EMAIL DELIVERY
// ---------------------------------------------------------------------------
export async function fetchResendStatus(): Promise<{
  configured: boolean;
  recentDeliveries: Array<{ id: string; category: string; status: string; created_at: string; error_message: string | null }>;
}> {
  const token = await getAccessToken();
  const res = await fetch(getFnUrl('resend-email'), {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export async function sendResendEmail(params: {
  category: 'welcome' | 'weekly_report' | 'monthly_report' | 'overall_report' | 'reminder' | 'security' | 'workspace_invite';
  toEmail?: string;
  subject: string;
  html: string;
  dedupKey?: string;
}) {
  const token = await getAccessToken();
  const res = await fetch(getFnUrl('resend-email'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Email HTTP ${res.status}`);
  return data;
}

// ---------------------------------------------------------------------------
// MYNO AI AUDIT & UNDO LAYER
// ---------------------------------------------------------------------------
export async function recordAiActionAndLog(params: {
  userId: string;
  actionType: string;
  targetTable: SyncEntityTable;
  targetRecordId: string;
  summary: string;
  previousSnapshot: Record<string, unknown> | null;
  newSnapshot: Record<string, unknown>;
  operation: 'upsert' | 'delete';
}): Promise<AiActionLogItem> {
  await mutateLocalAndEnqueue(
    params.userId,
    params.targetTable,
    params.targetRecordId,
    params.operation,
    params.newSnapshot,
  );

  const entry: AiActionLogItem = {
    id: crypto.randomUUID(),
    user_id: params.userId,
    action_type: params.actionType,
    target_table: params.targetTable,
    target_record_id: params.targetRecordId,
    summary: params.summary,
    previous_snapshot: params.previousSnapshot,
    new_snapshot: params.newSnapshot,
    status: 'executed',
    undone_at: null,
    created_at: new Date().toISOString(),
  };

  await db.ai_action_history.put(entry);
  if (supabase && navigator.onLine) {
    try {
      await supabase.from('ai_action_history').insert(entry);
    } catch {
      // Non-fatal sync fallback
    }
  }
  return entry;
}

export async function undoAiAction(userId: string, actionId: string): Promise<void> {
  const entry = await db.ai_action_history.get(actionId);
  if (!entry || entry.user_id !== userId || entry.status !== 'executed') {
    throw new Error('Action cannot be undone.');
  }

  const table = entry.target_table as SyncEntityTable;
  if (entry.previous_snapshot) {
    await mutateLocalAndEnqueue(userId, table, entry.target_record_id, 'upsert', entry.previous_snapshot);
  } else {
    await mutateLocalAndEnqueue(userId, table, entry.target_record_id, 'delete', {
      ...(entry.new_snapshot || {}),
      id: entry.target_record_id,
    });
  }

  const nowIso = new Date().toISOString();
  await db.ai_action_history.update(actionId, { status: 'undone', undone_at: nowIso });
  if (supabase && navigator.onLine) {
    try {
      await supabase.from('ai_action_history').update({ status: 'undone', undone_at: nowIso }).eq('id', actionId);
    } catch {
      // Non-fatal sync fallback
    }
  }
}
