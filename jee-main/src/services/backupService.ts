import { db } from '../lib/offline/db';
import { mutateLocalAndEnqueue } from '../lib/offline/syncEngine';
import { backupEnvelopeSchema } from '../lib/validation/schemas';
import type { SyncEntityTable } from '../types/domain';

const EXPORT_TABLES: Array<Exclude<SyncEntityTable, 'profiles'>> = [
  'syllabus_chapters',
  'chapter_progress',
  'study_sessions',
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
  'break_records',
  'ai_memories',
];

/**
 * Exports all non-secret tracker data for the authenticated user.
 * Never exports API keys, auth tokens, or encrypted credentials.
 */
export async function buildUserBackupJson(userId: string) {
  const data: Record<string, unknown[]> = {};
  for (const tbl of EXPORT_TABLES) {
    const rows = await db[tbl].where('user_id').equals(userId).toArray();
    data[tbl] = rows.filter((r) => !(r as { deleted_at?: string | null }).deleted_at);
  }
  return {
    schemaVersion: 2 as const,
    exportedAt: new Date().toISOString(),
    app: 'CanonEvent-2028' as const,
    data,
  };
}

export function exportRowsToCsv(rows: Array<Record<string, unknown>>, filename: string): void {
  if (!rows.length) return;
  const headers = Array.from(
    rows.reduce((set, r) => {
      Object.keys(r).forEach((k) => set.add(k));
      return set;
    }, new Set<string>()),
  );
  const escapeCell = (val: unknown) => {
    const str = val === null || val === undefined ? '' : typeof val === 'object' ? JSON.stringify(val) : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };
  const lines = [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => escapeCell(r[h])).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export interface BackupPreviewSummary {
  valid: boolean;
  error?: string;
  counts: Record<string, number>;
  duplicateCounts: Record<string, number>;
  parsedData?: ReturnType<typeof backupEnvelopeSchema.parse>;
}

export async function previewBackupRestore(userId: string, rawJson: string): Promise<BackupPreviewSummary> {
  try {
    const parsedRaw = JSON.parse(rawJson);
    const parsed = backupEnvelopeSchema.parse(parsedRaw);
    const counts: Record<string, number> = {};
    const duplicateCounts: Record<string, number> = {};

    for (const tbl of EXPORT_TABLES) {
      const incoming = parsed.data[tbl] || [];
      counts[tbl] = incoming.length;
      const existing = await db[tbl].where('user_id').equals(userId).toArray();
      const existingIds = new Set(existing.map((r) => String((r as { id: string }).id)));
      duplicateCounts[tbl] = incoming.filter((r) => existingIds.has(String(r.id || ''))).length;
    }

    return { valid: true, counts, duplicateCounts, parsedData: parsed };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid backup JSON file.',
      counts: {},
      duplicateCounts: {},
    };
  }
}

export async function applyBackupRestore(
  userId: string,
  parsed: ReturnType<typeof backupEnvelopeSchema.parse>,
  mode: 'merge_skip_duplicates' | 'replace_all',
): Promise<{ importedCount: number }> {
  let importedCount = 0;

  for (const tbl of EXPORT_TABLES) {
    const existing = await db[tbl].where('user_id').equals(userId).toArray();
    const existingIds = new Set(existing.map((r) => String((r as { id: string }).id)));

    if (mode === 'replace_all') {
      for (const ex of existing) {
        const exObj = ex as unknown as Record<string, unknown>;
        await mutateLocalAndEnqueue(userId, tbl, String(exObj.id), 'delete', exObj);
      }
    }

    const rows = parsed.data[tbl] || [];
    for (const row of rows) {
      const recId = typeof row.id === 'string' && row.id ? row.id : crypto.randomUUID();
      if (mode === 'merge_skip_duplicates' && existingIds.has(recId)) continue;
      await mutateLocalAndEnqueue(userId, tbl, recId, 'upsert', {
        ...row,
        id: recId,
        user_id: userId,
        deleted_at: null,
      });
      importedCount++;
    }
  }

  return { importedCount };
}
