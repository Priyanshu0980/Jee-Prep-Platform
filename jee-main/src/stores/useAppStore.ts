import { create } from 'zustand';
import type { AccentTheme, DensityMode, StudyType, ThemeMode } from '../types/domain';
import type { SyncStatusKind } from '../lib/offline/syncEngine';

export interface InAppNotification {
  id: string;
  title: string;
  body: string;
  kind: 'info' | 'warn' | 'success' | 'error';
  createdAt: string;
  read: boolean;
}

export interface TimerState {
  isRunning: boolean;
  mode: 'stopwatch' | 'pomodoro' | 'custom';
  targetMinutes: number;
  subject: string;
  chapterId: string | null;
  chapterName: string;
  studyType: StudyType;
  notes: string;
  startedAtMs: number | null;
  accumulatedMs: number;
  clientOpId: string;
}

interface AppState {
  theme: ThemeMode;
  accent: AccentTheme;
  density: DensityMode;
  sidebarCollapsed: boolean;
  commandPaletteOpen: boolean;
  syncStatus: SyncStatusKind;
  pendingOutboxCount: number;
  conflictCount: number;
  lastSyncedAt: string | null;
  syncError: string | null;
  notifications: InAppNotification[];
  timer: TimerState;

  setTheme: (theme: ThemeMode) => void;
  setAccent: (accent: AccentTheme) => void;
  setDensity: (density: DensityMode) => void;
  toggleSidebar: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setSyncMeta: (meta: {
    status?: SyncStatusKind;
    pendingOutboxCount?: number;
    conflictCount?: number;
    lastSyncedAt?: string | null;
    syncError?: string | null;
  }) => void;
  pushNotification: (n: Omit<InAppNotification, 'id' | 'createdAt' | 'read'>) => void;
  markNotificationsRead: () => void;
  setTimer: (updater: Partial<TimerState> | ((prev: TimerState) => TimerState)) => void;
  resetTimerState: () => void;
}

const DEFAULT_TIMER: TimerState = {
  isRunning: false,
  mode: 'stopwatch',
  targetMinutes: 50,
  subject: 'Physics',
  chapterId: null,
  chapterName: '',
  studyType: 'Study',
  notes: '',
  startedAtMs: null,
  accumulatedMs: 0,
  clientOpId: '',
};

function readInitialTheme(): ThemeMode {
  try {
    const v = localStorage.getItem('apexjee_theme');
    if (v === 'light' || v === 'dark' || v === 'amoled') return v;
  } catch {
    // ignore
  }
  return 'dark';
}

export const useAppStore = create<AppState>((set) => ({
  theme: readInitialTheme(),
  accent: 'electric-blue',
  density: 'comfortable',
  sidebarCollapsed: false,
  commandPaletteOpen: false,
  syncStatus: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced',
  pendingOutboxCount: 0,
  conflictCount: 0,
  lastSyncedAt: null,
  syncError: null,
  notifications: [],
  timer: { ...DEFAULT_TIMER, clientOpId: crypto.randomUUID() },

  setTheme: (theme) => {
    try {
      localStorage.setItem('apexjee_theme', theme);
      document.documentElement.dataset.theme = theme;
    } catch {
      // ignore
    }
    set({ theme });
  },

  setAccent: (accent) => {
    try {
      document.documentElement.dataset.accent = accent === 'electric-blue' ? '' : accent;
    } catch {
      // ignore
    }
    set({ accent });
  },

  setDensity: (density) => set({ density }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setSyncMeta: (meta) =>
    set((s) => ({
      syncStatus: meta.status ?? s.syncStatus,
      pendingOutboxCount: meta.pendingOutboxCount ?? s.pendingOutboxCount,
      conflictCount: meta.conflictCount ?? s.conflictCount,
      lastSyncedAt: meta.lastSyncedAt !== undefined ? meta.lastSyncedAt : s.lastSyncedAt,
      syncError: meta.syncError !== undefined ? meta.syncError : s.syncError,
    })),

  pushNotification: (n) =>
    set((s) => ({
      notifications: [
        {
          ...n,
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
          read: false,
        },
        ...s.notifications,
      ].slice(0, 20),
    })),

  markNotificationsRead: () =>
    set((s) => ({
      notifications: s.notifications.map((n) => ({ ...n, read: true })),
    })),

  setTimer: (updater) =>
    set((s) => ({
      timer: typeof updater === 'function' ? updater(s.timer) : { ...s.timer, ...updater },
    })),

  resetTimerState: () =>
    set((s) => ({
      timer: {
        ...DEFAULT_TIMER,
        subject: s.timer.subject,
        mode: s.timer.mode,
        targetMinutes: s.timer.targetMinutes,
        clientOpId: crypto.randomUUID(),
      },
    })),
}));
