import { useCallback, useEffect, useRef } from 'react';
import { getConflictOperations, getPendingOutboxCount, pullUserSnapshotFromSupabase, syncOutbox } from '../lib/offline/syncEngine';
import { useAppStore } from '../stores/useAppStore';

export function useSyncManager(userId: string | undefined) {
  const { setSyncMeta, pushNotification } = useAppStore();
  const syncingRef = useRef(false);

  const runSync = useCallback(
    async (pullAfter = false) => {
      if (!userId || syncingRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const pending = await getPendingOutboxCount(userId);
        setSyncMeta({ status: 'offline', pendingOutboxCount: pending });
        return;
      }

      syncingRef.current = true;
      setSyncMeta({ status: 'syncing', syncError: null });

      try {
        const res = await syncOutbox(userId);
        if (pullAfter) {
          await pullUserSnapshotFromSupabase(userId);
        }
        const pending = await getPendingOutboxCount(userId);
        const conflicts = await getConflictOperations(userId);

        if (conflicts.length > 0) {
          setSyncMeta({
            status: 'conflict',
            pendingOutboxCount: pending,
            conflictCount: conflicts.length,
          });
          pushNotification({
            title: 'Sync conflict detected',
            body: `${conflicts.length} item(s) need conflict review in Settings -> Data & Sync.`,
            kind: 'warn',
          });
        } else if (res.failedCount > 0) {
          setSyncMeta({
            status: 'error',
            pendingOutboxCount: pending,
            conflictCount: 0,
            syncError: 'Some changes could not sync yet. Will retry automatically.',
          });
        } else {
          setSyncMeta({
            status: 'synced',
            pendingOutboxCount: pending,
            conflictCount: 0,
            lastSyncedAt: new Date().toISOString(),
            syncError: null,
          });
        }
      } catch (err) {
        const pending = await getPendingOutboxCount(userId);
        setSyncMeta({
          status: 'error',
          pendingOutboxCount: pending,
          syncError: err instanceof Error ? err.message : 'Synchronization failed',
        });
      } finally {
        syncingRef.current = false;
      }
    },
    [pushNotification, setSyncMeta, userId],
  );

  useEffect(() => {
    if (!userId) return;

    // Initial sync check
    void runSync(true);

    const onOnline = () => void runSync(true);
    const onOffline = async () => {
      const pending = await getPendingOutboxCount(userId);
      setSyncMeta({ status: 'offline', pendingOutboxCount: pending });
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const interval = window.setInterval(() => {
      if (navigator.onLine) {
        void runSync(false);
      }
    }, 20000);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.clearInterval(interval);
    };
  }, [runSync, setSyncMeta, userId]);

  return { runSync };
}
