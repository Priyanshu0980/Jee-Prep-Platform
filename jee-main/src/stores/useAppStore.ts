import { create } from 'zustand';
import type { AccentTheme, AiMode, DensityMode, MynoPageContext, StudyType, ThemeMode } from '../types/domain';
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
  distractions: number;
  startedAtMs: number | null;
  accumulatedMs: number;
  clientOpId: string;
}

export type RightPanelKind = 'myno' | 'quick_actions' | 'chapter' | 'task' | 'test' | null;

interface AppState {
  theme: ThemeMode;
  resolvedTheme: 'dark' | 'light';
  accent: AccentTheme;
  density: DensityMode;
  sidebarCollapsed: boolean;
  commandPaletteOpen: boolean;
  rightPanel: RightPanelKind;
  rightPanelTitle: string;
  mynoOpen: boolean;
  mynoMode: AiMode;
  mynoContext: MynoPageContext;
  pendingMynoPrompt: string | null;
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
  setRightPanel: (panel: RightPanelKind, title?: string) => void;
  setMynoOpen: (open: boolean) => void;
  setMynoMode: (mode: AiMode) => void;
  setMynoContext: (ctx: Partial<MynoPageContext>) => void;
  openMynoWithPrompt: (mode: AiMode, prompt?: string) => void;
  clearPendingMynoPrompt: () => void;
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
  distractions: 0,
  startedAtMs: null,
  accumulatedMs: 0,
  clientOpId: '',
};

function resolveEffectiveTheme(theme: ThemeMode): 'dark' | 'light' {
  if (theme === 'light') return 'light';
  if (theme === 'system' && typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}

function applyThemeToDom(theme: ThemeMode) {
  const effective = resolveEffectiveTheme(theme);
  try {
    localStorage.setItem('canonevent_theme', theme);
    document.documentElement.dataset.theme = effective;
  } catch {
    // ignore
  }
  return effective;
}

function readInitialTheme(): ThemeMode {
  try {
    const v = localStorage.getItem('canonevent_theme') || localStorage.getItem('apexjee_theme');
    if (v === 'light' || v === 'dark' || v === 'system' || v === 'amoled') return v;
  } catch {
    // ignore
  }
  return 'dark';
}

function readInitialSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem('canonevent_sidebar_collapsed') === 'true';
  } catch {
    return false;
  }
}

const initialTheme = readInitialTheme();
const initialResolved = typeof document !== 'undefined' ? applyThemeToDom(initialTheme) : 'dark';

export const useAppStore = create<AppState>((set) => ({
  theme: initialTheme,
  resolvedTheme: initialResolved,
  accent: 'electric-blue',
  density: 'comfortable',
  sidebarCollapsed: readInitialSidebarCollapsed(),
  commandPaletteOpen: false,
  rightPanel: null,
  rightPanelTitle: 'Contextual Panel',
  mynoOpen: false,
  mynoMode: 'mentor',
  mynoContext: { route: '/app', pageLabel: 'Dashboard' },
  pendingMynoPrompt: null,
  syncStatus: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced',
  pendingOutboxCount: 0,
  conflictCount: 0,
  lastSyncedAt: null,
  syncError: null,
  notifications: [],
  timer: { ...DEFAULT_TIMER, clientOpId: crypto.randomUUID() },

  setTheme: (theme) => {
    const resolvedTheme = applyThemeToDom(theme);
    set({ theme, resolvedTheme });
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

  toggleSidebar: () =>
    set((s) => {
      const next = !s.sidebarCollapsed;
      try {
        localStorage.setItem('canonevent_sidebar_collapsed', String(next));
      } catch {
        // ignore
      }
      return { sidebarCollapsed: next };
    }),

  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setRightPanel: (panel, title) =>
    set({ rightPanel: panel, rightPanelTitle: title || 'Contextual Assistant' }),
  setMynoOpen: (open) => set({ mynoOpen: open }),
  setMynoMode: (mode) => set({ mynoMode: mode }),
  setMynoContext: (ctx) => set((s) => ({ mynoContext: { ...s.mynoContext, ...ctx } })),
  openMynoWithPrompt: (mode, prompt) =>
    set({
      mynoOpen: true,
      mynoMode: mode,
      pendingMynoPrompt: prompt ?? null,
    }),
  clearPendingMynoPrompt: () => set({ pendingMynoPrompt: null }),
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
      ].slice(0, 25),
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

// Keep System theme synchronized if OS appearance changes
if (typeof window !== 'undefined' && window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    const st = useAppStore.getState();
    if (st.theme === 'system') {
      st.setTheme('system');
    }
  });
}
