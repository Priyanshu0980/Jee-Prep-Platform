import type { Table } from 'dexie';
import { db } from './db';
import { supabase } from '../supabase/client';
import type { OutboxOperation, SyncEntityTable } from '../../types/domain';

export type SyncStatusKind = 'online' | 'offline' | 'syncing' | 'synced' | 'error' | 'conflict';

const SYNC_TABLES: SyncEntityTable[] = [
  'profiles',
  'syllabus_chapters',
  'chapter_progress',
  'study_sessions',
  'break_records',
  'daily_notes',
  'tasks',
  'tests',
  'test_papers',
  'practice_logs',
  'mistakes',
  'backlog_items',
  'sleep_logs',
  'revision_schedules',
  'report_cards',
  'ai_memories',
];

function resolveConflictTarget(table: SyncEntityTable, payload: Record<string, unknown>): string {
  if (table === 'study_sessions' && payload.client_op_id) return 'user_id,client_op_id';
  if (table === 'chapter_progress') return 'user_id,chapter_id';
  if (table === 'daily_notes') return 'user_id,note_date';
  if (table === 'sleep_logs') return 'user_id,sleep_date';
  if (table === 'test_papers') return 'test_id,paper_number';
  return 'id';
}

function getDexieTable(name: SyncEntityTable): Table<Record<string, unknown>, string> {
  return db[name] as unknown as Table<Record<string, unknown>, string>;
}

/**
 * Writes mutation locally to IndexedDB first and enqueues an idempotent outbox operation.
 * Collapses multiple pending upserts to the same (user_id, table, record_id) so reloads
 * and rapid edits never produce duplicate server inserts.
 */
export async function mutateLocalAndEnqueue(
  userId: string,
  table: SyncEntityTable,
  recordId: string,
  operation: 'upsert' | 'delete',
  payload: Record<string, unknown>,
): Promise<OutboxOperation> {
  const nowIso = new Date().toISOString();
  const dexieTable = getDexieTable(table);

  const normalizedPayload: Record<string, unknown> = {
    ...payload,
    id: recordId,
    ...(table === 'profiles' ? {} : { user_id: userId }),
    updated_at: nowIso,
    ...(operation === 'delete' && table !== 'profiles' ? { deleted_at: nowIso } : {}),
  };

  await dexieTable.put(normalizedPayload);

  // Deduplicate pending outbox items for the same record
  const existingOps = await db.outbox
    .where('record_id')
    .equals(recordId)
    .and((op) => op.user_id === userId && op.table === table && (op.status === 'pending' || op.status === 'failed'))
    .toArray();

  for (const old of existingOps) {
    await db.outbox.delete(old.op_id);
  }

  const outboxOp: OutboxOperation = {
    op_id: crypto.randomUUID(),
    user_id: userId,
    table,
    record_id: recordId,
    operation,
    payload: normalizedPayload,
    client_timestamp: nowIso,
    retry_count: 0,
    status: 'pending',
  };

  await db.outbox.put(outboxOp);
  return outboxOp;
}

export async function getPendingOutboxCount(userId: string): Promise<number> {
  return db.outbox.where('user_id').equals(userId).count();
}

export async function getConflictOperations(userId: string): Promise<OutboxOperation[]> {
  return db.outbox
    .where('user_id')
    .equals(userId)
    .and((op) => op.status === 'conflict')
    .toArray();
}

export async function resolveConflictOperation(
  opId: string,
  resolution: 'keep_local' | 'keep_server',
): Promise<void> {
  const op = await db.outbox.get(opId);
  if (!op) return;

  const dexieTable = getDexieTable(op.table);
  if (resolution === 'keep_server') {
    if (op.server_snapshot) {
      await dexieTable.put(op.server_snapshot);
    }
    await db.outbox.delete(opId);
    return;
  }

  // Keep local: adopt server version + 1 and re-queue
  const serverVersion = Number(op.server_snapshot?.version ?? 1);
  const nextPayload = {
    ...op.payload,
    version: serverVersion,
    updated_at: new Date().toISOString(),
  };
  await dexieTable.put(nextPayload);
  await db.outbox.put({
    ...op,
    payload: nextPayload,
    status: 'pending',
    retry_count: 0,
    last_error: undefined,
    server_snapshot: undefined,
  });
}

/**
 * Pushes all pending / failed outbox operations for the authenticated user to Supabase.
 * Performs optimistic version checks to detect concurrent multi-device edits.
 */
export async function syncOutbox(userId: string): Promise<{
  syncedCount: number;
  failedCount: number;
  conflictCount: number;
}> {
  if (!supabase || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return { syncedCount: 0, failedCount: 0, conflictCount: 0 };
  }

  const ops = await db.outbox
    .where('user_id')
    .equals(userId)
    .and((op) => op.status === 'pending' || op.status === 'failed')
    .sortBy('client_timestamp');

  let syncedCount = 0;
  let failedCount = 0;
  let conflictCount = 0;

  for (const op of ops) {
    await db.outbox.update(op.op_id, { status: 'syncing' });

    try {
      const idCol = op.table === 'profiles' ? 'id' : 'id';
      const ownerCol = op.table === 'profiles' ? 'id' : 'user_id';

      // Check existing server version to detect conflicts without silent overwrites
      const { data: existing, error: fetchErr } = await supabase
        .from(op.table)
        .select('*')
        .eq(idCol, op.record_id)
        .eq(ownerCol, userId)
        .maybeSingle();

      if (fetchErr) throw fetchErr;

      const localBaseVersion = Number(op.payload.version ?? 1);
      if (existing && Number(existing.version ?? 1) > localBaseVersion) {
        await db.outbox.update(op.op_id, {
          status: 'conflict',
          server_snapshot: existing as Record<string, unknown>,
          last_error: 'Server record has a newer version from another session.',
        });
        conflictCount++;
        continue;
      }

      if (op.operation === 'delete' && op.table !== 'profiles') {
        const deletedAt = String(op.payload.deleted_at || new Date().toISOString());
        if (existing) {
          const { error: delErr } = await supabase
            .from(op.table)
            .update({ deleted_at: deletedAt })
            .eq('id', op.record_id)
            .eq('user_id', userId);
          if (delErr) throw delErr;
        }
        await db.outbox.delete(op.op_id);
        syncedCount++;
        continue;
      }

      const cleanPayload = { ...op.payload };
      if (existing) {
        const { data: updated, error: updErr } = await supabase
          .from(op.table)
          .update(cleanPayload)
          .eq(idCol, op.record_id)
          .eq(ownerCol, userId)
          .select()
          .single();
        if (updErr) throw updErr;
        if (updated) await getDexieTable(op.table).put(updated as Record<string, unknown>);
      } else {
        const { data: inserted, error: insErr } = await supabase
          .from(op.table)
          .upsert(cleanPayload, {
            onConflict: resolveConflictTarget(op.table, cleanPayload),
          })
          .select()
          .single();
        if (insErr) throw insErr;
        if (inserted) await getDexieTable(op.table).put(inserted as Record<string, unknown>);
      }

      await db.outbox.delete(op.op_id);
      syncedCount++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync failed';
      await db.outbox.update(op.op_id, {
        status: 'failed',
        retry_count: op.retry_count + 1,
        last_error: msg.slice(0, 200),
      });
      failedCount++;
    }
  }

  return { syncedCount, failedCount, conflictCount };
}

/**
 * Pulls latest user-scoped data from Supabase into IndexedDB without clobbering
 * records that currently have unsynced local outbox operations.
 */
export async function pullUserSnapshotFromSupabase(userId: string): Promise<void> {
  if (!supabase || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return;
  }

  const pendingOps = await db.outbox.where('user_id').equals(userId).toArray();
  const dirtyKeys = new Set(pendingOps.map((op) => `${op.table}:${op.record_id}`));

  for (const table of SYNC_TABLES) {
    const ownerCol = table === 'profiles' ? 'id' : 'user_id';
    const { data, error } = await supabase.from(table).select('*').eq(ownerCol, userId);
    if (error || !data) continue;

    const dexieTable = getDexieTable(table);
    const toPut: Array<Record<string, unknown>> = [];
    for (const row of data) {
      const rowId = String((row as Record<string, unknown>).id || '');
      if (!rowId || dirtyKeys.has(`${table}:${rowId}`)) continue;
      toPut.push(row as Record<string, unknown>);
    }
    if (toPut.length) {
      await dexieTable.bulkPut(toPut);
    }
  }
}
