import { useCallback, useEffect, useRef, useState } from 'react';
import { db } from '../lib/offline/db';
import { mutateLocalAndEnqueue } from '../lib/offline/syncEngine';
import { useAppStore } from '../stores/useAppStore';
import { trackProductEvent } from '../services/analyticsTracker';
import type { BreakRecord, StudySession, StudyType } from '../types/domain';

export function computeElapsedMs(startedAtMs: number | null, accumulatedMs: number, nowMs = Date.now()): number {
  if (!startedAtMs) return accumulatedMs;
  return Math.max(0, accumulatedMs + Math.max(0, nowMs - startedAtMs));
}

export interface CompletedSessionSummary {
  id: string;
  subject: string;
  chapterName: string;
  studyType: StudyType;
  durationSeconds: number;
  distractions: number;
  notes: string;
}

function playGentleChime(volume: number) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 528;
    gain.gain.value = Math.max(0, Math.min(1, volume)) * 0.15;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // ignore audio block
  }
}

export function useFocusTimer(
  userId: string | undefined,
  onSessionSaved?: (summary?: CompletedSessionSummary) => void,
) {
  const { timer, setTimer, resetTimerState, pushNotification } = useAppStore();
  const [elapsedMs, setElapsedMs] = useState(() =>
    computeElapsedMs(timer.startedAtMs, timer.accumulatedMs),
  );
  const [inactivityGapMinutes, setInactivityGapMinutes] = useState<number | null>(null);
  const [lastCompleted, setLastCompleted] = useState<CompletedSessionSummary | null>(null);
  const completedRef = useRef(false);

  // Sound & alert preferences (muted by default per spec)
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('canonevent_timer_sound') === 'true';
    } catch {
      return false;
    }
  });
  const [soundVolume, setSoundVolume] = useState<number>(0.4);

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

  // Restore snapshot from IndexedDB + detect unusually long inactivity (>15m idle while running)
  useEffect(() => {
    if (!userId) return;
    let active = true;
    db.active_timers.get(userId).then((snap) => {
      if (!active || !snap) return;
      const now = Date.now();
      if (snap.isRunning && snap.updatedAtMs && now - snap.updatedAtMs > 15 * 60_000) {
        setInactivityGapMinutes(Math.round((now - snap.updatedAtMs) / 60_000));
      }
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

  const stopAndSave = useCallback(
    async (overrideTotalSeconds?: number) => {
      if (!userId || completedRef.current) return;
      const totalMs =
        overrideTotalSeconds !== undefined
          ? overrideTotalSeconds * 1000
          : computeElapsedMs(timer.startedAtMs, timer.accumulatedMs);
      const totalSeconds = Math.floor(totalMs / 1000);

      completedRef.current = true;
      const opId = timer.clientOpId || crypto.randomUUID();
      const endedAt = new Date();
      const startedAt = new Date(endedAt.getTime() - totalMs);

      const snapshotMeta = {
        subject: timer.subject,
        chapterName: timer.chapterName.trim(),
        studyType: timer.studyType,
        distractions: timer.distractions,
        notes: timer.notes.trim(),
      };

      resetTimerState();
      setElapsedMs(0);
      setInactivityGapMinutes(null);
      await db.active_timers.delete(userId);

      if (totalSeconds >= 10) {
        const id = crypto.randomUUID();
        const session: StudySession = {
          id,
          user_id: userId,
          subject: snapshotMeta.subject,
          chapter_id: timer.chapterId,
          chapter_name: snapshotMeta.chapterName,
          study_type: snapshotMeta.studyType,
          mode: timer.mode,
          started_at: startedAt.toISOString(),
          ended_at: endedAt.toISOString(),
          duration_seconds: totalSeconds,
          notes:
            snapshotMeta.distractions > 0
              ? `${snapshotMeta.notes ? `${snapshotMeta.notes} | ` : ''}Distractions: ${snapshotMeta.distractions}`
              : snapshotMeta.notes,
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

        const summary: CompletedSessionSummary = {
          id,
          ...snapshotMeta,
          durationSeconds: totalSeconds,
        };
        setLastCompleted(summary);

        if (soundEnabled) {
          playGentleChime(soundVolume);
        }
        pushNotification({
          title: 'Study session saved',
          body: `${Math.round(totalSeconds / 60)} min logged for ${snapshotMeta.subject}${
            snapshotMeta.chapterName ? ` · ${snapshotMeta.chapterName}` : ''
          }.`,
          kind: 'success',
        });
        trackProductEvent('study_session_created', { mode: timer.mode });
        onSessionSaved?.(summary);
      }
      completedRef.current = false;
    },
    [onSessionSaved, pushNotification, resetTimerState, soundEnabled, soundVolume, timer, userId],
  );

  // Exclude inactivity gap into separate break_records (never counts toward study hours!)
  const resolveInactivityGap = useCallback(
    async (countAsStudy: boolean) => {
      if (!userId || !inactivityGapMinutes) return;
      if (!countAsStudy) {
        const gapSec = inactivityGapMinutes * 60;
        const now = Date.now();
        const breakRec: BreakRecord = {
          id: crypto.randomUUID(),
          user_id: userId,
          session_id: null,
          started_at: new Date(now - gapSec * 1000).toISOString(),
          ended_at: new Date(now).toISOString(),
          duration_seconds: gapSec,
          kind: 'inactivity_excluded',
          notes: `Excluded ${inactivityGapMinutes}m inactive gap from focus timer`,
          version: 1,
          updated_at: new Date(now).toISOString(),
          deleted_at: null,
        };
        await mutateLocalAndEnqueue(
          userId,
          'break_records',
          breakRec.id,
          'upsert',
          breakRec as unknown as Record<string, unknown>,
        );

        const currentMs = computeElapsedMs(timer.startedAtMs, timer.accumulatedMs);
        const trimmedMs = Math.max(0, currentMs - gapSec * 1000);
        const next = {
          ...timer,
          accumulatedMs: trimmedMs,
          startedAtMs: timer.isRunning ? now : null,
        };
        setTimer(next);
        setElapsedMs(trimmedMs);
        await persistSnapshot(next);
      }
      setInactivityGapMinutes(null);
    },
    [inactivityGapMinutes, persistSnapshot, setTimer, timer, userId],
  );

  const logBreakMinutes = useCallback(
    async (minutes: number, notes = 'Scheduled break') => {
      if (!userId || minutes <= 0) return;
      const ended = new Date();
      const started = new Date(ended.getTime() - minutes * 60_000);
      const breakRec: BreakRecord = {
        id: crypto.randomUUID(),
        user_id: userId,
        session_id: null,
        started_at: started.toISOString(),
        ended_at: ended.toISOString(),
        duration_seconds: Math.round(minutes * 60),
        kind: 'break',
        notes,
        version: 1,
        updated_at: ended.toISOString(),
        deleted_at: null,
      };
      await mutateLocalAndEnqueue(
        userId,
        'break_records',
        breakRec.id,
        'upsert',
        breakRec as unknown as Record<string, unknown>,
      );
    },
    [userId],
  );

  // Heartbeat + wall-clock tick every 250ms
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
    setInactivityGapMinutes(null);
    if (userId) await db.active_timers.delete(userId);
  }, [resetTimerState, userId]);

  const updateMeta = useCallback(
    async (patch: {
      subject?: string;
      chapterId?: string | null;
      chapterName?: string;
      studyType?: StudyType;
      notes?: string;
      distractions?: number;
      mode?: 'stopwatch' | 'pomodoro' | 'custom';
      targetMinutes?: number;
    }) => {
      const next = { ...timer, ...patch };
      setTimer(next);
      await persistSnapshot(next);
    },
    [persistSnapshot, setTimer, timer],
  );

  const toggleSound = useCallback((enabled: boolean) => {
    setSoundEnabled(enabled);
    try {
      localStorage.setItem('canonevent_timer_sound', String(enabled));
    } catch {
      // ignore
    }
  }, []);

  const remainingSeconds =
    timer.mode === 'stopwatch'
      ? null
      : Math.max(0, Math.ceil((timer.targetMinutes * 60_000 - elapsedMs) / 1000));

  return {
    timer,
    elapsedSeconds: Math.floor(elapsedMs / 1000),
    remainingSeconds,
    inactivityGapMinutes,
    lastCompleted,
    clearLastCompleted: () => setLastCompleted(null),
    resolveInactivityGap,
    logBreakMinutes,
    soundEnabled,
    soundVolume,
    setSoundVolume,
    toggleSound,
    start,
    pause,
    stopAndSave,
    reset,
    updateMeta,
  };
}
