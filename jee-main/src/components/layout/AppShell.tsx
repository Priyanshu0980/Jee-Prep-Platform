import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  FileBarChart2,
  FileText,
  Flag,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PanelRightOpen,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Target,
  Timer,
  User,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo, MynoAiOrbitIcon } from '../ui/BrandLogo';
import { FocusPlayerBar } from './FocusPlayerBar';
import { CommandPalette } from './CommandPalette';
import { MynoAiWidget } from '../../features/ai/MynoAiWidget';
import { useAppStore } from '../../stores/useAppStore';
import { useAuth } from '../../hooks/useAuth';
import { useSyncManager } from '../../hooks/useSyncManager';
import { trackProductEvent } from '../../services/analyticsTracker';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
}

const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: 'Overview',
    items: [
      { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true },
    ],
  },
  {
    label: 'Preparation',
    items: [
      { to: '/app/syllabus', label: 'Syllabus', icon: BookOpen },
      { to: '/app/focus', label: 'Study Sessions', icon: Timer },
      { to: '/app/practice', label: 'Practice', icon: Target },
      { to: '/app/backlogs', label: 'Backlogs', icon: Layers },
      { to: '/app/mistakes', label: 'Mistakes', icon: Flag },
    ],
  },
  {
    label: 'Performance',
    items: [
      { to: '/app/tests', label: 'Tests', icon: FileText },
      { to: '/app/analytics', label: 'Analytics', icon: BarChart3 },
      { to: '/app/reports', label: 'Reports', icon: FileBarChart2 },
    ],
  },
  {
    label: 'Planning',
    items: [
      { to: '/app/planner', label: 'Planner', icon: Calendar },
      { to: '/app/calendar', label: 'Calendar', icon: CalendarDays },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { to: '/app/myno', label: 'Myno AI', icon: Sparkles },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { to: '/app/workspace', label: 'Shared Workspace', icon: Users },
    ],
  },
  {
    label: 'Account',
    items: [
      { to: '/app/profile', label: 'Profile', icon: User },
      { to: '/app/settings', label: 'Settings', icon: Settings },
    ],
  },
];

// Mobile hybrid bottom bar: Dashboard, Syllabus, Planner, Analytics, and More
const MOBILE_BOTTOM_TABS = [
  { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/app/syllabus', label: 'Syllabus', icon: BookOpen },
  { to: '/app/planner', label: 'Planner', icon: Calendar },
  { to: '/app/analytics', label: 'Analytics', icon: BarChart3 },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    theme,
    setTheme,
    sidebarCollapsed,
    toggleSidebar,
    setCommandPaletteOpen,
    rightPanel,
    rightPanelTitle,
    setRightPanel,
    mynoContext,
    setMynoContext,
    openMynoWithPrompt,
    syncStatus,
    pendingOutboxCount,
    conflictCount,
    notifications,
    markNotificationsRead,
  } = useAppStore();
  const { runSync } = useSyncManager(user?.id);

  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutConfirmPending, setLogoutConfirmPending] = useState<number | null>(null);

  useEffect(() => {
    const labelMap: Record<string, string> = {
      '/app': 'Dashboard',
      '/app/today': 'Today',
      '/app/syllabus': 'Syllabus',
      '/app/focus': 'Study Sessions',
      '/app/practice': 'Practice',
      '/app/backlogs': 'Backlogs',
      '/app/mistakes': 'Mistakes',
      '/app/tests': 'Tests',
      '/app/analytics': 'Analytics',
      '/app/reports': 'Reports',
      '/app/planner': 'Planner',
      '/app/calendar': 'Calendar',
      '/app/myno': 'Myno AI',
      '/app/workspace': 'Shared Workspace',
      '/app/profile': 'Profile',
      '/app/settings': 'Settings',
    };
    const pageLabel = labelMap[location.pathname] || 'Workspace';
    setMynoContext({ route: location.pathname, pageLabel });
    trackProductEvent('page_view', { route: location.pathname });
  }, [location.pathname, setMynoContext]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleLogout = async (force = false) => {
    const res = await signOut(force);
    if (res.blockedByUnsynced) {
      setLogoutConfirmPending(res.pendingCount);
      return;
    }
    setLogoutConfirmPending(null);
    navigate('/');
  };

  const renderSyncPill = () => {
    if (syncStatus === 'offline') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-300">
          <CloudOff className="h-3.5 w-3.5" />
          Offline{pendingOutboxCount > 0 ? ` · ${pendingOutboxCount} queued` : ''}
        </span>
      );
    }
    if (syncStatus === 'syncing') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/30 bg-blue-500/15 px-2.5 py-1 text-xs font-medium text-blue-300">
          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          Syncing
        </span>
      );
    }
    if (syncStatus === 'conflict') {
      return (
        <button
          type="button"
          onClick={() => navigate('/app/settings?tab=data')}
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-300"
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          {conflictCount} conflict{conflictCount > 1 ? 's' : ''}
        </button>
      );
    }
    if (syncStatus === 'error') {
      return (
        <button
          type="button"
          onClick={() => void runSync(false)}
          className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-300"
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          Sync failed · Retry
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={() => void runSync(true)}
        title="All changes synced — click to refresh"
        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--ok)]" />
        <span className="hidden sm:inline">Synced</span>
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      {/* Desktop Hybrid Grouped Sidebar */}
      <aside
        aria-label="Main navigation"
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] transition-[width] duration-200 md:flex ${
          sidebarCollapsed ? 'w-[76px]' : 'w-60'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-4">
          <button type="button" onClick={() => navigate('/app')} className="flex items-center">
            <BrandLogo size={32} showWordmark={!sidebarCollapsed} compact />
          </button>
          <button
            type="button"
            onClick={toggleSidebar}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!sidebarCollapsed && (
                <div className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                          isActive
                            ? 'bg-[var(--accent-soft)] text-[var(--accent-cyan)] shadow-[inset_3px_0_0_var(--accent-electric)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-[var(--border-subtle)] p-3 pb-20">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-subtle)] px-3 py-2">
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  {profile?.display_name || user?.email?.split('@')[0] || 'Aspirant'}
                </div>
                <div className="truncate text-[11px] text-[var(--text-muted)]">
                  JEE {profile?.target_year || 2028} · {profile?.prep_type || 'Dropper'}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => void handleLogout(false)}
              title="Sign out"
              aria-label="Sign out"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--bad)]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Frame + Contextual Right Panel */}
      <div className={`transition-[padding] duration-200 ${sidebarCollapsed ? 'md:pl-[76px]' : 'md:pl-60'}`}>
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-primary)]/90 px-4 backdrop-blur-md md:px-6">
          <div className="flex items-center gap-2 md:hidden">
            <BrandLogo size={26} compact />
          </div>

          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            className="hidden max-w-md flex-1 items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-sm text-[var(--text-muted)] transition hover:border-[var(--border-strong)] sm:flex"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              <span>Search chapters, tests, tasks, Myno...</span>
            </span>
            <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono-num text-[10px]">
              Ctrl K
            </kbd>
          </button>

          <div className="flex items-center gap-2">
            {renderSyncPill()}

            <button
              type="button"
              onClick={() =>
                setRightPanel(rightPanel ? null : 'quick_actions', `${mynoContext.pageLabel} · Quick Panel`)
              }
              title="Toggle contextual right panel"
              aria-label="Toggle contextual right panel"
              className={`hidden h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium lg:inline-flex ${
                rightPanel
                  ? 'border-[var(--accent-electric)] bg-[var(--accent-soft)] text-[var(--accent-cyan)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
              }`}
            >
              <PanelRightOpen className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Open search"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] sm:hidden"
            >
              <Search className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : theme === 'light' ? 'system' : 'dark')}
              aria-label="Cycle theme (Dark / Light / System)"
              title={`Theme: ${theme}`}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {theme === 'light' ? (
                <Sun className="h-4 w-4" />
              ) : theme === 'system' ? (
                <Monitor className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  markNotificationsRead();
                }}
                aria-label="Notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--accent-electric)]" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-3 shadow-2xl">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Activity &amp; Reminders
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-[var(--accent-fg)]"
                    >
                      Close
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                      No alerts right now. Stay consistent.
                    </p>
                  ) : (
                    <div className="max-h-64 space-y-2 overflow-y-auto">
                      {notifications.map((n) => (
                        <div
                          key={n.id}
                          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5"
                        >
                          <div className="text-xs font-semibold text-[var(--text-primary)]">{n.title}</div>
                          <div className="mt-0.5 text-xs text-[var(--text-secondary)]">{n.body}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Adaptive Workspace + Contextual Right Panel */}
        <div className="mx-auto flex max-w-7xl gap-6 px-4 pb-36 pt-5 md:px-6 md:pb-28">
          <main className="min-w-0 flex-1">{children}</main>

          {rightPanel && (
            <aside
              aria-label="Contextual right panel"
              className="hidden w-80 shrink-0 space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 lg:block h-fit sticky top-20"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
                <span className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                  <MynoAiOrbitIcon size={18} />
                  {rightPanelTitle}
                </span>
                <button
                  type="button"
                  onClick={() => setRightPanel(null)}
                  aria-label="Close contextual panel"
                  className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-2.5 text-xs text-[var(--text-secondary)]">
                <p>
                  Active Module: <strong className="text-[var(--text-primary)]">{mynoContext.pageLabel}</strong>
                </p>
                {mynoContext.selectedSubject && (
                  <p>
                    Subject Focus: <strong>{mynoContext.selectedSubject}</strong>
                  </p>
                )}
                <div className="space-y-1.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRightPanel(null);
                      openMynoWithPrompt('mentor', `Give me 3 actionable recommendations for my ${mynoContext.pageLabel} workflow.`);
                    }}
                    className="w-full rounded-xl bg-[var(--accent)] px-3 py-2 font-semibold text-white hover:bg-[var(--accent-electric)]"
                  >
                    Ask Myno AI about {mynoContext.pageLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/app/practice')}
                    className="w-full rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-left hover:border-[var(--border-strong)]"
                  >
                    + Quick Log Practice
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/app/tests?new=1')}
                    className="w-full rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-left hover:border-[var(--border-strong)]"
                  >
                    + Enter Mock Test
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/app/reports')}
                    className="w-full rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-left hover:border-[var(--border-strong)]"
                  >
                    View Intelligence Reports
                  </button>
                </div>
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Persistent Spotify-like Bottom Focus Bar */}
      <FocusPlayerBar />

      {/* Floating Contextual Myno AI Assistant */}
      <MynoAiWidget />

      {/* Mobile "More" Full Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/60 backdrop-blur-sm md:hidden">
          <div className="max-h-[82vh] overflow-y-auto rounded-t-3xl border-t border-[var(--border-strong)] bg-[var(--bg-sidebar)] p-5">
            <div className="mb-4 flex items-center justify-between">
              <BrandLogo size={26} compact />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-card)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4">
              {NAV_GROUPS.map((g) => (
                <div key={g.label}>
                  <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {g.label}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {g.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.end}
                          onClick={() => setMobileMenuOpen(false)}
                          className={({ isActive }) =>
                            `flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
                              isActive
                                ? 'bg-[var(--accent-soft)] text-[var(--accent-cyan)]'
                                : 'bg-[var(--bg-card)] text-[var(--text-secondary)]'
                            }`
                          }
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void handleLogout(false)}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 py-2.5 text-xs font-semibold text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      )}

      {/* Mobile Hybrid Bottom Navigation: Dashboard, Syllabus, Planner, Analytics, More */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 flex h-16 items-center justify-around border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/95 backdrop-blur-md md:hidden"
      >
        {MOBILE_BOTTOM_TABS.map((t) => {
          const Icon = t.icon;
          return (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium ${
                  isActive ? 'text-[var(--accent-cyan)]' : 'text-[var(--text-secondary)]'
                }`
              }
            >
              <Icon className="h-5 w-5" />
              <span>{t.label}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)]"
        >
          <Menu className="h-5 w-5" />
          <span>More</span>
        </button>
      </nav>

      {/* Command Palette */}
      <CommandPalette />

      {/* Unsynced Logout Warning Dialog */}
      {logoutConfirmPending !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">Unsynced offline changes</h3>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              You have <strong className="text-[var(--warn)]">{logoutConfirmPending}</strong> change(s) queued offline
              that have not synced to the cloud yet. Signing out now will clear local user data on this device.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLogoutConfirmPending(null)}
                className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium"
              >
                Cancel &amp; stay signed in
              </button>
              <button
                type="button"
                onClick={() => void handleLogout(true)}
                className="rounded-xl bg-[var(--bad)] px-4 py-2 text-sm font-semibold text-white"
              >
                Discard &amp; sign out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
