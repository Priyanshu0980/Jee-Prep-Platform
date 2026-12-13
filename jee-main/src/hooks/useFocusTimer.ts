import { useCallback, useEffect, useRef, useState } from 'react';
import { db } from '../lib/offline/db';
import { mutateLocalAndEnqueue } from '../lib/offline/syncEngine';
import { useAppStore } from '../stores/useAppStore';
import type { StudySession, StudyType } from '../types/domain';

export function computeElapsedMs(startedAtMs: number | null, accumulatedMs: number, nowMs = Date.now()): number {
  if (!startedAtMs) return accumulatedMs;
  return Math.max(0, accumulatedMs + Math.max(0, nowMs - startedAtMs));
}

export function useFocusTimer(userId: string | undefined, onSessionSaved?: () => void) {
  const { timer, setTimer, resetTimerState, pushNotification } = useAppStore();
  const [elapsedMs, setElapsedMs] = useState(() =>
    computeElapsedMs(timer.startedAtMs, timer.accumulatedMs),
  );
  const completedRef = useRef(false);

  // Persist timer snapshot to IndexedDB whenever core timer state changes
  const persistSnapshot = useCallback(
    async (next: typeof timer) => {
      if (!userId) return;
      await db.active_timers.put({
        user_id: userId,
        isRunning: next.isRunning,
        mode: next.mode,
        targetMinutes: next.targetMinutes,
        subject: next.subject,
        chapterId: next.chapterId,
        chapterName: next.chapterName,
        studyType: next.studyType,
        notes: next.notes,
        startedAtMs: next.startedAtMs,
        accumulatedMs: next.accumulatedMs,
        clientOpId: next.clientOpId || crypto.randomUUID(),
        updatedAtMs: Date.now(),
      });
    },
    [userId],
  );

  // Restore timer snapshot from IndexedDB on mount / user switch (survives reload & offline)
  useEffect(() => {
    if (!userId) return;
    let active = true;
    db.active_timers.get(userId).then((snap) => {
      if (!active || !snap) return;
      setTimer({
        isRunning: snap.isRunning,
        mode: snap.mode,
        targetMinutes: snap.targetMinutes,
        subject: snap.subject,
        chapterId: snap.chapterId,
        chapterName: snap.chapterName,
        studyType: snap.studyType,
        notes: snap.notes,
        startedAtMs: snap.startedAtMs,
        accumulatedMs: snap.accumulatedMs,
        clientOpId: snap.clientOpId || crypto.randomUUID(),
      });
      setElapsedMs(computeElapsedMs(snap.startedAtMs, snap.accumulatedMs));
    });
    return () => {
      active = false;
    };
  }, [setTimer, userId]);

  const stopAndSave = useCallback(async () => {
    if (!userId || completedRef.current) return;
    const totalMs = computeElapsedMs(timer.startedAtMs, timer.accumulatedMs);
    const totalSeconds = Math.floor(totalMs / 1000);

    completedRef.current = true;
    const opId = timer.clientOpId || crypto.randomUUID();
    const endedAt = new Date();
    const startedAt = new Date(endedAt.getTime() - totalMs);

    resetTimerState();
    setElapsedMs(0);
    await db.active_timers.delete(userId);

    if (totalSeconds >= 10) {
      const id = crypto.randomUUID();
      const session: StudySession = {
        id,
        user_id: userId,
        subject: timer.subject,
        chapter_id: timer.chapterId,
        chapter_name: timer.chapterName.trim(),
        study_type: timer.studyType,
        mode: timer.mode,
        started_at: startedAt.toISOString(),
        ended_at: endedAt.toISOString(),
        duration_seconds: totalSeconds,
        notes: timer.notes.trim(),
        is_manual: false,
        client_op_id: opId,
        version: 1,
        updated_at: endedAt.toISOString(),
        deleted_at: null,
      };
      await mutateLocalAndEnqueue(
        userId,
        'study_sessions',
        id,
        'upsert',
        session as unknown as Record<string, unknown>,
      );
      pushNotification({
        title: 'Study session saved',
        body: `${Math.round(totalSeconds / 60)} min logged for ${timer.subject}${timer.chapterName ? ` · ${timer.chapterName}` : ''}.`,
        kind: 'success',
      });
      onSessionSaved?.();
    }
    completedRef.current = false;
  }, [onSessionSaved, pushNotification, resetTimerState, timer, userId]);

  // Tick every 250ms using wall-clock timestamps (accurate across background tabs & screen lock)
  useEffect(() => {
    const update = () => {
      const nextMs = computeElapsedMs(timer.startedAtMs, timer.accumulatedMs);
      setElapsedMs(nextMs);
      if (timer.isRunning && timer.mode !== 'stopwatch') {
        const targetMs = timer.targetMinutes * 60_000;
        if (nextMs >= targetMs && !completedRef.current) {
          void stopAndSave();
        }
      }
    };
    update();
    if (!timer.isRunning) return;
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [stopAndSave, timer.accumulatedMs, timer.isRunning, timer.mode, timer.startedAtMs, timer.targetMinutes]);

  const start = useCallback(async () => {
    const next = {
      ...timer,
      isRunning: true,
      startedAtMs: Date.now(),
      clientOpId: timer.clientOpId || crypto.randomUUID(),
    };
    setTimer(next);
    await persistSnapshot(next);
  }, [persistSnapshot, setTimer, timer]);

  const pause = useCallback(async () => {
    if (!timer.isRunning) return;
    const totalMs = computeElapsedMs(timer.startedAtMs, timer.accumulatedMs);
    const next = {
      ...timer,
      isRunning: false,
      startedAtMs: null,
      accumulatedMs: totalMs,
    };
    setTimer(next);
    setElapsedMs(totalMs);
    await persistSnapshot(next);
  }, [persistSnapshot, setTimer, timer]);

  const reset = useCallback(async () => {
    resetTimerState();
    setElapsedMs(0);
    if (userId) await db.active_timers.delete(userId);
  }, [resetTimerState, userId]);

  const updateMeta = useCallback(
    async (patch: {
      subject?: string;
      chapterId?: string | null;
      chapterName?: string;
      studyType?: StudyType;
      notes?: string;
      mode?: 'stopwatch' | 'pomodoro' | 'custom';
      targetMinutes?: number;
    }) => {
      const next = { ...timer, ...patch };
      setTimer(next);
      await persistSnapshot(next);
    },
    [persistSnapshot, setTimer, timer],
  );

  const remainingSeconds =
    timer.mode === 'stopwatch'
      ? null
      : Math.max(0, Math.ceil((timer.targetMinutes * 60_000 - elapsedMs) / 1000));

  return {
    timer,
    elapsedSeconds: Math.floor(elapsedMs / 1000),
    remainingSeconds,
    start,
    pause,
    stopAndSave,
    reset,
    updateMeta,
  };
}
