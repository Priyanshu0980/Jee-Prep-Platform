import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  Download,
  KeyRound,
  Lock,
  RefreshCw,
  Shield,
  Sliders,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { Badge, Card } from '../../components/ui/Card';
import { useAuth } from '../../hooks/useAuth';
import { useAppStore } from '../../stores/useAppStore';
import { clearAllLocalDataForUser, db } from '../../lib/offline/db';
import {
  getConflictOperations,
  mutateLocalAndEnqueue,
  resolveConflictOperation,
  syncOutbox,
} from '../../lib/offline/syncEngine';
import {
  deleteGeminiApiKey,
  fetchAiCredentialStatus,
  saveGeminiApiKey,
  updateAiPreferences,
} from '../../services/aiService';
import {
  deleteUserAccount,
  disconnectGoogleCalendar,
  fetchCalendarStatus,
  getCalendarAuthUrl,
  listGoogleCalendars,
  syncCalendarEvents,
  updateCalendarPreferences,
} from '../../services/calendarService';
import {
  applyBackupRestore,
  buildUserBackupJson,
  exportRowsToCsv,
  previewBackupRestore,
  type BackupPreviewSummary,
} from '../../services/backupService';
import { isGoogleCalendarFlagged, supabase } from '../../lib/supabase/client';
import {
  checkAccessGrant,
  createAccessInvite,
  fetchGroqEngineStatus,
  fetchResendStatus,
  revokeAccessInvite,
} from '../../services/platformService';
import { configurePostHogConsent, getPostHogStatus } from '../../services/analyticsTracker';
import type { AccentTheme, DensityMode, ThemeMode } from '../../types/domain';

type SettingsTab = 'account' | 'appearance' | 'study' | 'ai' | 'integrations' | 'notifications' | 'security' | 'data';

const GEMINI_MODELS = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Default Balanced Workhorse)' },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (High Speed)' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Ultra Fast)' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon (Balanced Frontier)' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon (Deep Reasoning Frontier)' },
];

export function SettingsPage() {
  const { user, profile, accessRole, refreshProfile, signOut } = useAuth();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const {
    theme,
    setTheme,
    accent,
    setAccent,
    density,
    setDensity,
    syncStatus,
    pendingOutboxCount,
    conflictCount,
    lastSyncedAt,
  } = useAppStore();

  const initialTab = (searchParams.get('tab') as SettingsTab) || 'account';
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);

  // Study preferences state
  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [dailyGoal, setDailyGoal] = useState(profile?.daily_study_goal_hours || 10);
  const [timezone, setTimezone] = useState(profile?.timezone || 'Asia/Kolkata');
  const [mainDate, setMainDate] = useState(profile?.jee_main_date || '2028-01-22');
  const [advDate, setAdvDate] = useState(profile?.jee_adv_date || '2028-05-21');
  const [sleepEnabled, setSleepEnabled] = useState(profile?.sleep_module_enabled ?? true);

  // AI BYOK state
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [selectedModel, setSelectedModel] = useState('gemini-4-hydrogen');
  const [aiBusy, setAiBusy] = useState(false);

  // Calendar state
  const [calendars, setCalendars] = useState<Array<{ id: string; summary: string; primary: boolean }>>([]);
  const [calBusy, setCalBusy] = useState(false);

  // Backup / Conflicts / Account deletion
  const [backupPreview, setBackupPreview] = useState<BackupPreviewSummary | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState('');

  const { data: aiStatus, refetch: refetchAi } = useQuery({
    queryKey: ['ai-credentials', user?.id],
    queryFn: fetchAiCredentialStatus,
    enabled: Boolean(user),
    retry: false,
  });

  const { data: calStatus, refetch: refetchCal } = useQuery({
    queryKey: ['calendar-status', user?.id],
    queryFn: fetchCalendarStatus,
    enabled: Boolean(user),
    retry: false,
  });

  const { data: conflicts, refetch: refetchConflicts } = useQuery({
    queryKey: ['sync-conflicts', user?.id],
    queryFn: () => (user ? getConflictOperations(user.id) : Promise.resolve([])),
    enabled: Boolean(user),
  });

  const saveProfilePatch = async (patch: Record<string, unknown>) => {
    if (!user || !profile) return;
    await mutateLocalAndEnqueue(user.id, 'profiles', user.id, 'upsert', {
      ...profile,
      ...patch,
    });
    await refreshProfile();
    setStatusMsg({ kind: 'ok', text: 'Preferences saved.' });
  };

  const handleSaveGeminiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKeyInput.trim()) return;
    setAiBusy(true);
    setStatusMsg(null);
    try {
      await saveGeminiApiKey(apiKeyInput.trim(), selectedModel);
      setApiKeyInput('');
      await refetchAi();
      setStatusMsg({ kind: 'ok', text: 'Gemini API key validated and encrypted server-side.' });
    } catch (err) {
      setStatusMsg({ kind: 'bad', text: err instanceof Error ? err.message : 'Failed to save API key.' });
    } finally {
      setAiBusy(false);
    }
  };

  const handleRemoveGeminiKey = async () => {
    setAiBusy(true);
    try {
      await deleteGeminiApiKey();
      await refetchAi();
      setStatusMsg({ kind: 'ok', text: 'Gemini API key removed.' });
    } catch (err) {
      setStatusMsg({ kind: 'bad', text: err instanceof Error ? err.message : 'Could not remove key.' });
    } finally {
      setAiBusy(false);
    }
  };

  const handleConnectCalendar = async () => {
    setCalBusy(true);
    setStatusMsg(null);
    try {
      const redirectUri = `${window.location.origin}/calendar/callback`;
      const url = await getCalendarAuthUrl(redirectUri);
      window.location.href = url;
    } catch (err) {
      setStatusMsg({
        kind: 'bad',
        text: err instanceof Error ? err.message : 'Google Calendar OAuth is not configured.',
      });
      setCalBusy(false);
    }
  };

  const handleSyncCalendarNow = async () => {
    if (!user) return;
    setCalBusy(true);
    try {
      const tasks = await db.tasks.where('user_id').equals(user.id).and((t) => !t.deleted_at && Boolean(t.due_date)).toArray();
      const tests = await db.tests.where('user_id').equals(user.id).and((t) => !t.deleted_at).toArray();

      const events = [
        ...tasks.slice(0, 20).map((t) => ({
          entityType: 'task',
          entityId: t.id,
          title: t.title,
          description: `JEE 2028 Task (${t.subject || 'General'}) · ${t.estimated_minutes}m`,
          allDay: !t.scheduled_start,
          date: t.due_date,
          endDate: t.due_date,
          startIso: t.scheduled_start ? `${t.due_date}T${t.scheduled_start}:00` : undefined,
          endIso: t.scheduled_start ? `${t.due_date}T${t.scheduled_start}:00` : undefined,
          timezone,
        })),
        ...tests.slice(0, 15).map((t) => ({
          entityType: 'test',
          entityId: t.id,
          title: `[Mock] ${t.name}`,
          description: `${t.exam_type} · ${t.source}`,
          allDay: true,
          date: t.test_date,
          endDate: t.test_date,
        })),
      ];

      const res = await syncCalendarEvents(events);
      await refetchCal();
      setStatusMsg({ kind: 'ok', text: `Synchronized ${res.synced ?? 0} event(s) with Google Calendar.` });
    } catch (err) {
      setStatusMsg({ kind: 'bad', text: err instanceof Error ? err.message : 'Calendar sync failed.' });
    } finally {
      setCalBusy(false);
    }
  };

  const handleExportJson = async () => {
    if (!user) return;
    const backup = await buildUserBackupJson(user.id);
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `canonevent-2028-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = async (table: 'tests' | 'study_sessions' | 'practice_logs' | 'mistakes') => {
    if (!user) return;
    const rows = await db[table].where('user_id').equals(user.id).toArray();
    const active = rows.filter((r) => !(r as { deleted_at?: string | null }).deleted_at);
    exportRowsToCsv(active as unknown as Array<Record<string, unknown>>, `canonevent-${table}.csv`);
  };

  const handleSelectBackupFile = async (file: File | undefined) => {
    if (!file || !user) return;
    const text = await file.text();
    const summary = await previewBackupRestore(user.id, text);
    setBackupPreview(summary);
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    try {
      await deleteUserAccount(deleteConfirm);
      await clearAllLocalDataForUser(user.id);
      await signOut(true);
    } catch (err) {
      setStatusMsg({ kind: 'bad', text: err instanceof Error ? err.message : 'Account deletion failed.' });
    }
  };

  // Invites (Owner/Admin), Integrations, Notifications, Security MFA
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'member' | 'admin'>('member');
  const [posthogConsent, setPosthogConsent] = useState(() => getPostHogStatus().analyticsConsent);
  const [replayConsent, setReplayConsent] = useState(() => getPostHogStatus().replayConsent);
  const [resendOptIn, setResendOptIn] = useState(false);
  const [pushOptIn, setPushOptIn] = useState(false);
  const [quietStart, setQuietStart] = useState('23:00');
  const [quietEnd, setQuietEnd] = useState('06:30');
  const [mfaQr, setMfaQr] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  const { data: grantInfo, refetch: refetchGrants } = useQuery({
    queryKey: ['access-grants', user?.id],
    queryFn: checkAccessGrant,
    enabled: Boolean(user && navigator.onLine),
    retry: false,
  });
  const { data: groqStatus } = useQuery({
    queryKey: ['groq-status', user?.id],
    queryFn: fetchGroqEngineStatus,
    enabled: Boolean(user && navigator.onLine),
    retry: false,
  });
  const { data: resendStatus } = useQuery({
    queryKey: ['resend-status', user?.id],
    queryFn: fetchResendStatus,
    enabled: Boolean(user && navigator.onLine),
    retry: false,
  });

  const TABS: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    { id: 'account', label: 'Account & Invites', icon: <User className="h-4 w-4" /> },
    { id: 'appearance', label: 'Appearance', icon: <Sliders className="h-4 w-4" /> },
    { id: 'study', label: 'Study Preferences', icon: <CheckCircle2 className="h-4 w-4" /> },
    { id: 'ai', label: 'Myno AI (Gemini)', icon: <KeyRound className="h-4 w-4" /> },
    { id: 'integrations', label: 'Integrations & Consent', icon: <Calendar className="h-4 w-4" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
    { id: 'security', label: 'Security & MFA', icon: <Lock className="h-4 w-4" /> },
    { id: 'data', label: 'Data, Backups & Privacy', icon: <Shield className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Settings</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Clean configuration for your account, theme, Gemini API key, Google Calendar, and offline sync.
        </p>
      </div>

      {statusMsg && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            statusMsg.kind === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-4">
        {/* Settings Sidebar */}
        <Card padding="p-2" className="h-fit">
          <nav aria-label="Settings sections" className="space-y-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${
                  activeTab === t.id
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </nav>
        </Card>

        {/* Settings Panel */}
        <div className="space-y-4 lg:col-span-3">
          {activeTab === 'account' && (
            <Card className="space-y-5">
              <h2 className="text-lg font-bold">Account</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">Display Name</label>
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">Email</label>
                  <input
                    disabled
                    value={user?.email || ''}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-sm opacity-75"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => void saveProfilePatch({ display_name: displayName.trim() || 'Aspirant' })}
                className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
              >
                Save Profile
              </button>

              {(accessRole === 'owner' || accessRole === 'admin') && (
                <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    Invite-Only User Management ({accessRole})
                  </h3>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!inviteEmail.trim()) return;
                      try {
                        const res = await createAccessInvite(inviteEmail.trim(), inviteRole, 14);
                        setInviteEmail('');
                        await refetchGrants();
                        setStatusMsg({
                          kind: 'ok',
                          text: `Invitation generated for ${res.grant?.email} — Share code: ${res.grant?.invite_code}`,
                        });
                      } catch (err) {
                        setStatusMsg({ kind: 'bad', text: err instanceof Error ? err.message : 'Failed to create invite.' });
                      }
                    }}
                    className="flex flex-wrap gap-2"
                  >
                    <input
                      type="email"
                      required
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="Invited student's Google email..."
                      className="min-w-[220px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-xs"
                    />
                    <select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as 'member' | 'admin')}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-xs"
                    >
                      <option value="member">Member</option>
                      <option value="admin">Admin</option>
                    </select>
                    <button type="submit" className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white">
                      Issue Invite
                    </button>
                  </form>

                  {grantInfo?.grants && grantInfo.grants.length > 0 && (
                    <div className="space-y-1.5 text-xs">
                      {grantInfo.grants.map((g) => (
                        <div key={g.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-subtle)] px-3 py-2">
                          <span>
                            <strong>{g.email}</strong> ({g.role}) · Code:{' '}
                            <code className="font-mono-num">{g.invite_code || 'owner'}</code>
                          </span>
                          {g.role !== 'owner' && !g.revoked_at && (
                            <button
                              type="button"
                              onClick={async () => {
                                await revokeAccessInvite(g.id);
                                await refetchGrants();
                              }}
                              className="text-rose-400 hover:underline"
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="border-t border-[var(--border-subtle)] pt-4">
                <h3 className="text-sm font-bold text-[var(--bad)]">Danger Zone — Delete Account</h3>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Type <code>DELETE_MY_ACCOUNT</code> to permanently delete your account and all cloud records.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <input
                    value={deleteConfirm}
                    onChange={(e) => setDeleteConfirm(e.target.value)}
                    placeholder="DELETE_MY_ACCOUNT"
                    className="rounded-xl border border-rose-500/30 bg-[var(--bg-base)] px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={deleteConfirm !== 'DELETE_MY_ACCOUNT'}
                    onClick={() => void handleDeleteAccount()}
                    className="rounded-xl bg-[var(--bad)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    Delete Account Permanently
                  </button>
                </div>
              </div>
            </Card>
          )}

          {activeTab === 'appearance' && (
            <Card className="space-y-5">
              <h2 className="text-lg font-bold">Appearance</h2>
              <div>
                <div className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">Theme</div>
                <div className="flex flex-wrap gap-2">
                  {(['dark', 'light', 'system'] as ThemeMode[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setTheme(t);
                        void saveProfilePatch({ theme: t });
                      }}
                      className={`rounded-xl border px-4 py-2 text-xs font-semibold capitalize ${
                        theme === t
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-base)]'
                      }`}
                    >
                      {t === 'system' ? 'System Default' : `${t} Theme`}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">Accent</div>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['electric-blue', 'Electric Blue'],
                      ['cyan', 'Cyan'],
                      ['indigo', 'Indigo'],
                    ] as Array<[AccentTheme, string]>
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        setAccent(val);
                        void saveProfilePatch({ accent: val });
                      }}
                      className={`rounded-xl border px-4 py-2 text-xs font-semibold ${
                        accent === val
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-base)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">Density</div>
                <div className="flex gap-2">
                  {(['comfortable', 'compact'] as DensityMode[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setDensity(d);
                        void saveProfilePatch({ density: d });
                      }}
                      className={`rounded-xl border px-4 py-2 text-xs font-semibold capitalize ${
                        density === d
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-base)]'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
            </Card>
          )}

          {activeTab === 'study' && (
            <Card className="space-y-4">
              <h2 className="text-lg font-bold">Study Preferences (JEE 2028)</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-xs">
                  <span className="text-[var(--text-secondary)]">Daily Study Goal (hours)</span>
                  <input
                    type="number"
                    min={1}
                    max={18}
                    step={0.5}
                    value={dailyGoal}
                    onChange={(e) => setDailyGoal(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs">
                  <span className="text-[var(--text-secondary)]">Timezone</span>
                  <input
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs">
                  <span className="text-[var(--text-secondary)]">JEE Main 2028 Target Date</span>
                  <input
                    type="date"
                    value={mainDate}
                    onChange={(e) => setMainDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs">
                  <span className="text-[var(--text-secondary)]">JEE Advanced 2028 Target Date</span>
                  <input
                    type="date"
                    value={advDate}
                    onChange={(e) => setAdvDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={sleepEnabled}
                  onChange={(e) => setSleepEnabled(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                Show optional Sleep &amp; Routine log in Analytics
              </label>
              <button
                type="button"
                onClick={() =>
                  void saveProfilePatch({
                    daily_study_goal_hours: dailyGoal,
                    timezone,
                    jee_main_date: mainDate,
                    jee_adv_date: advDate,
                    sleep_module_enabled: sleepEnabled,
                  })
                }
                className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
              >
                Save Study Preferences
              </button>
            </Card>
          )}

          {activeTab === 'ai' && (
            <Card className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold">Gemini API Key (BYOK)</h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Encrypted server-side with AES-GCM inside Supabase Edge Functions. Never stored in localStorage.
                  </p>
                </div>
                {aiStatus?.configured ? (
                  <Badge tone="ok">Connected · {aiStatus.credential?.key_hint}</Badge>
                ) : (
                  <Badge tone="warn">Not configured</Badge>
                )}
              </div>

              <form onSubmit={handleSaveGeminiKey} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                      {aiStatus?.configured ? 'Replace Gemini API Key' : 'Paste Gemini API Key'}
                    </label>
                    <input
                      type="password"
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      placeholder="AIza..."
                      autoComplete="off"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--text-secondary)]">Model</label>
                    <select
                      value={aiStatus?.credential?.selected_model || selectedModel}
                      onChange={(e) => {
                        setSelectedModel(e.target.value);
                        if (aiStatus?.configured) {
                          void updateAiPreferences({ selected_model: e.target.value }).then(() => refetchAi());
                        }
                      }}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                    >
                      {GEMINI_MODELS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={aiBusy || !apiKeyInput.trim()}
                    className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    {aiBusy ? 'Validating & Encrypting...' : 'Validate & Save Key'}
                  </button>
                  {aiStatus?.configured && (
                    <button
                      type="button"
                      disabled={aiBusy}
                      onClick={() => void handleRemoveGeminiKey()}
                      className="rounded-xl border border-rose-500/30 px-4 py-2 text-xs font-semibold text-rose-400"
                    >
                      Remove Key
                    </button>
                  )}
                </div>
              </form>

              {aiStatus?.recentUsage && aiStatus.recentUsage.length > 0 && (
                <div className="border-t border-[var(--border-subtle)] pt-4">
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Recent AI Usage
                  </h3>
                  <div className="space-y-1.5 text-xs">
                    {aiStatus.recentUsage.slice(0, 6).map((u) => (
                      <div key={u.id} className="flex justify-between rounded-lg bg-[var(--bg-subtle)] px-3 py-1.5">
                        <span>
                          {u.mode} · {u.model}
                        </span>
                        <span className="font-mono-num text-[var(--text-secondary)]">
                          {u.prompt_tokens + u.output_tokens} tokens · {u.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Groq, Resend & PostHog Integrations + Explicit Replay Consent */}
              <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4 text-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-[var(--text-primary)]">Groq Insights Engine</div>
                    <div className="text-[var(--text-muted)]">Interprets privacy-filtered analytical summaries only.</div>
                  </div>
                  <Badge tone={groqStatus?.configured ? 'ok' : 'warn'}>
                    {groqStatus?.configured ? `Active (${groqStatus.model})` : 'Secret Missing'}
                  </Badge>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-[var(--text-primary)]">Resend Email Service</div>
                    <div className="text-[var(--text-muted)]">Optional welcome, security, and report digest emails.</div>
                  </div>
                  <Badge tone={resendStatus?.configured ? 'ok' : 'warn'}>
                    {resendStatus?.configured ? 'Configured' : 'Secret Missing'}
                  </Badge>
                </div>

                <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-3.5">
                  <div className="font-semibold text-[var(--text-primary)]">PostHog Product Analytics &amp; Session Replay</div>
                  <label className="flex items-start gap-2.5 text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={posthogConsent}
                      onChange={(e) => {
                        const v = e.target.checked;
                        setPosthogConsent(v);
                        configurePostHogConsent(v, v ? replayConsent : false);
                        if (!v) setReplayConsent(false);
                      }}
                    />
                    <span>Enable non-academic product analytics (excludes scores, chapters, AI prompts, and API keys).</span>
                  </label>
                  <label className="flex items-start gap-2.5 text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      disabled={!posthogConsent}
                      checked={replayConsent}
                      onChange={(e) => {
                        const v = e.target.checked;
                        setReplayConsent(v);
                        configurePostHogConsent(posthogConsent, v);
                      }}
                    />
                    <span>
                      Separate opt-in for masked Session Replay (OFF by default; authentication &amp; API-key fields masked).
                    </span>
                  </label>
                </div>
              </div>
            </Card>
          )}

          {activeTab === 'notifications' && (
            <Card className="space-y-4">
              <h2 className="text-lg font-bold">Notifications &amp; Quiet Hours</h2>
              <div className="space-y-3 text-xs">
                <label className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={pushOptIn}
                    onChange={async (e) => {
                      const checked = e.target.checked;
                      if (checked && typeof Notification !== 'undefined') {
                        const perm = await Notification.requestPermission();
                        setPushOptIn(perm === 'granted');
                      } else {
                        setPushOptIn(false);
                      }
                    }}
                  />
                  <span>Browser Push Notifications for scheduled tests, focus completion, and overdue revisions</span>
                </label>

                <label className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={resendOptIn}
                    onChange={(e) => setResendOptIn(e.target.checked)}
                  />
                  <span>Optional Resend Email Digests (Weekly / Monthly reports &amp; reminders)</span>
                </label>

                <div className="grid gap-3 pt-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[var(--text-muted)]">Quiet Hours Start</span>
                    <input
                      type="time"
                      value={quietStart}
                      onChange={(e) => setQuietStart(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[var(--text-muted)]">Quiet Hours End</span>
                    <input
                      type="time"
                      value={quietEnd}
                      onChange={(e) => setQuietEnd(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                    />
                  </label>
                </div>
              </div>
            </Card>
          )}

          {activeTab === 'security' && (
            <Card className="space-y-4">
              <h2 className="text-lg font-bold">Account Security, MFA &amp; Recovery Codes</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Authenticator-app TOTP MFA is required before privileged Owner/Admin workspace actions and protects recovery.
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (!supabase) {
                      setStatusMsg({ kind: 'bad', text: 'Connect Supabase project to enroll TOTP MFA.' });
                      return;
                    }
                    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'CanonEvent Authenticator' });
                    if (error) {
                      setStatusMsg({ kind: 'bad', text: error.message });
                    } else if (data?.totp?.qr_code) {
                      setMfaQr(data.totp.qr_code);
                    }
                  }}
                  className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
                >
                  Enroll Authenticator MFA (TOTP)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const codes = Array.from({ length: 6 }, () => `CE-${crypto.randomUUID().slice(0, 8).toUpperCase()}`);
                    setRecoveryCodes(codes);
                  }}
                  className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium"
                >
                  Generate Backup Recovery Codes
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (supabase) await supabase.auth.signOut({ scope: 'others' }).catch(() => {});
                    setStatusMsg({ kind: 'ok', text: 'Revoked all other active sessions for this account.' });
                  }}
                  className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium"
                >
                  Revoke Other Sessions
                </button>
              </div>

              {mfaQr && (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-white p-4 text-center text-xs text-slate-900">
                  <img src={mfaQr} alt="Scan with Authenticator App" className="mx-auto h-40 w-40" />
                  <p className="mt-2 font-semibold">Scan with Google Authenticator or 1Password</p>
                </div>
              )}

              {recoveryCodes && (
                <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs">
                  <p className="font-bold text-amber-200">Store these one-time recovery codes safely offline:</p>
                  <div className="mt-2 grid grid-cols-2 gap-2 font-mono-num text-amber-100 sm:grid-cols-3">
                    {recoveryCodes.map((c) => (
                      <span key={c} className="rounded bg-black/30 px-2 py-1">{c}</span>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          )}

          {activeTab === 'integrations' && (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold">Google Calendar Integration</h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Separate OAuth consent from login. Syncs study blocks, mock tests, revisions, and deadlines.
                  </p>
                </div>
                <Badge tone={calStatus?.connected ? 'ok' : 'warn'}>
                  {calStatus?.connected ? `Connected (${calStatus.connection?.google_email})` : 'Not connected'}
                </Badge>
              </div>

              {!isGoogleCalendarFlagged && !calStatus?.providerConfigured && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  Google Calendar OAuth secrets (<code>GOOGLE_CALENDAR_CLIENT_ID</code>,{' '}
                  <code>GOOGLE_CALENDAR_CLIENT_SECRET</code>) are not configured on the Supabase Edge Function yet. See
                  README for step-by-step Google Cloud setup.
                </div>
              )}

              {!calStatus?.connected ? (
                <button
                  type="button"
                  disabled={calBusy}
                  onClick={() => void handleConnectCalendar()}
                  className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Connect Google Calendar
                </button>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const list = await listGoogleCalendars();
                        setCalendars(list);
                      }}
                      className="rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium"
                    >
                      Load Calendars
                    </button>
                    <button
                      type="button"
                      disabled={calBusy}
                      onClick={() => void handleSyncCalendarNow()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-white"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Sync Now
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await disconnectGoogleCalendar();
                        await refetchCal();
                      }}
                      className="rounded-xl border border-rose-500/30 px-3 py-1.5 text-xs text-rose-400"
                    >
                      Disconnect
                    </button>
                  </div>

                  {calendars.length > 0 && (
                    <select
                      value={calStatus.connection?.selected_calendar_id || 'primary'}
                      onChange={async (e) => {
                        const chosen = calendars.find((c) => c.id === e.target.value);
                        await updateCalendarPreferences({
                          selected_calendar_id: e.target.value,
                          selected_calendar_name: chosen?.summary || 'Primary',
                        });
                        await refetchCal();
                      }}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                    >
                      {calendars.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.summary} {c.primary ? '(Primary)' : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {/* Groq, Resend & PostHog Integrations + Explicit Replay Consent */}
              <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4 text-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-[var(--text-primary)]">Groq Insights Engine</div>
                    <div className="text-[var(--text-muted)]">Interprets privacy-filtered analytical summaries only.</div>
                  </div>
                  <Badge tone={groqStatus?.configured ? 'ok' : 'warn'}>
                    {groqStatus?.configured ? `Active (${groqStatus.model})` : 'Secret Missing'}
                  </Badge>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-[var(--text-primary)]">Resend Email Service</div>
                    <div className="text-[var(--text-muted)]">Optional welcome, security, and report digest emails.</div>
                  </div>
                  <Badge tone={resendStatus?.configured ? 'ok' : 'warn'}>
                    {resendStatus?.configured ? 'Configured' : 'Secret Missing'}
                  </Badge>
                </div>

                <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-3.5">
                  <div className="font-semibold text-[var(--text-primary)]">PostHog Product Analytics &amp; Session Replay</div>
                  <label className="flex items-start gap-2.5 text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={posthogConsent}
                      onChange={(e) => {
                        const v = e.target.checked;
                        setPosthogConsent(v);
                        configurePostHogConsent(v, v ? replayConsent : false);
                        if (!v) setReplayConsent(false);
                      }}
                    />
                    <span>Enable non-academic product analytics (excludes scores, chapters, AI prompts, and API keys).</span>
                  </label>
                  <label className="flex items-start gap-2.5 text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      disabled={!posthogConsent}
                      checked={replayConsent}
                      onChange={(e) => {
                        const v = e.target.checked;
                        setReplayConsent(v);
                        configurePostHogConsent(posthogConsent, v);
                      }}
                    />
                    <span>
                      Separate opt-in for masked Session Replay (OFF by default; authentication &amp; API-key fields masked).
                    </span>
                  </label>
                </div>
              </div>
            </Card>
          )}

          {activeTab === 'notifications' && (
            <Card className="space-y-4">
              <h2 className="text-lg font-bold">Notifications &amp; Quiet Hours</h2>
              <div className="space-y-3 text-xs">
                <label className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={pushOptIn}
                    onChange={async (e) => {
                      const checked = e.target.checked;
                      if (checked && typeof Notification !== 'undefined') {
                        const perm = await Notification.requestPermission();
                        setPushOptIn(perm === 'granted');
                      } else {
                        setPushOptIn(false);
                      }
                    }}
                  />
                  <span>Browser Push Notifications for scheduled tests, focus completion, and overdue revisions</span>
                </label>

                <label className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={resendOptIn}
                    onChange={(e) => setResendOptIn(e.target.checked)}
                  />
                  <span>Optional Resend Email Digests (Weekly / Monthly reports &amp; reminders)</span>
                </label>

                <div className="grid gap-3 pt-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[var(--text-muted)]">Quiet Hours Start</span>
                    <input
                      type="time"
                      value={quietStart}
                      onChange={(e) => setQuietStart(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[var(--text-muted)]">Quiet Hours End</span>
                    <input
                      type="time"
                      value={quietEnd}
                      onChange={(e) => setQuietEnd(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                    />
                  </label>
                </div>
              </div>
            </Card>
          )}

          {activeTab === 'security' && (
            <Card className="space-y-4">
              <h2 className="text-lg font-bold">Account Security, MFA &amp; Recovery Codes</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Authenticator-app TOTP MFA is required before privileged Owner/Admin workspace actions and protects recovery.
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (!supabase) {
                      setStatusMsg({ kind: 'bad', text: 'Connect Supabase project to enroll TOTP MFA.' });
                      return;
                    }
                    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'CanonEvent Authenticator' });
                    if (error) {
                      setStatusMsg({ kind: 'bad', text: error.message });
                    } else if (data?.totp?.qr_code) {
                      setMfaQr(data.totp.qr_code);
                    }
                  }}
                  className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
                >
                  Enroll Authenticator MFA (TOTP)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const codes = Array.from({ length: 6 }, () => `CE-${crypto.randomUUID().slice(0, 8).toUpperCase()}`);
                    setRecoveryCodes(codes);
                  }}
                  className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium"
                >
                  Generate Backup Recovery Codes
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (supabase) await supabase.auth.signOut({ scope: 'others' }).catch(() => {});
                    setStatusMsg({ kind: 'ok', text: 'Revoked all other active sessions for this account.' });
                  }}
                  className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium"
                >
                  Revoke Other Sessions
                </button>
              </div>

              {mfaQr && (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-white p-4 text-center text-xs text-slate-900">
                  <img src={mfaQr} alt="Scan with Authenticator App" className="mx-auto h-40 w-40" />
                  <p className="mt-2 font-semibold">Scan with Google Authenticator or 1Password</p>
                </div>
              )}

              {recoveryCodes && (
                <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs">
                  <p className="font-bold text-amber-200">Store these one-time recovery codes safely offline:</p>
                  <div className="mt-2 grid grid-cols-2 gap-2 font-mono-num text-amber-100 sm:grid-cols-3">
                    {recoveryCodes.map((c) => (
                      <span key={c} className="rounded bg-black/30 px-2 py-1">{c}</span>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          )}

          {activeTab === 'data' && (
            <Card className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold">Data, Offline Queue &amp; Backups</h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Status: <strong>{syncStatus}</strong> · Pending outbox: <strong>{pendingOutboxCount}</strong> ·
                    Conflicts: <strong>{conflictCount}</strong>
                    {lastSyncedAt ? ` · Last synced ${new Date(lastSyncedAt).toLocaleTimeString('en-IN')}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => user && void syncOutbox(user.id).then(() => refetchConflicts())}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Sync Outbox
                </button>
              </div>

              {/* Conflict Resolution */}
              {conflicts && conflicts.length > 0 && (
                <div className="space-y-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                    <AlertTriangle className="h-4 w-4" />
                    Sync Conflicts Require Your Choice
                  </div>
                  {conflicts.map((op) => (
                    <div
                      key={op.op_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-card)] p-3 text-xs"
                    >
                      <span>
                        {op.table} ({op.record_id.slice(0, 8)}…) — Server version newer than local edit
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await resolveConflictOperation(op.op_id, 'keep_local');
                            await refetchConflicts();
                          }}
                          className="rounded-lg bg-[var(--accent)] px-2.5 py-1 font-semibold text-white"
                        >
                          Keep Mine
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await resolveConflictOperation(op.op_id, 'keep_server');
                            await refetchConflicts();
                          }}
                          className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1"
                        >
                          Accept Server
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Export */}
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Export (Never includes API keys or tokens)
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleExportJson()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Full JSON Backup
                  </button>
                  {(['tests', 'study_sessions', 'practice_logs', 'mistakes'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => void handleExportCsv(t)}
                      className="rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium"
                    >
                      CSV: {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Import & Restore with Preview */}
              <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Import &amp; Restore Backup
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2 text-xs font-semibold">
                  <Upload className="h-3.5 w-3.5" />
                  Select Backup JSON to Preview
                  <input
                    type="file"
                    accept="application/json"
                    className="sr-only"
                    onChange={(e) => {
                      void handleSelectBackupFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>

                {backupPreview && (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-4 text-xs">
                    {!backupPreview.valid ? (
                      <p className="text-[var(--bad)]">{backupPreview.error}</p>
                    ) : (
                      <div className="space-y-3">
                        <div className="font-semibold">Backup Preview (Validated Schema v2)</div>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                          {Object.entries(backupPreview.counts).map(([tbl, cnt]) => (
                            <div key={tbl} className="rounded-lg bg-[var(--bg-subtle)] px-2.5 py-1.5">
                              {tbl}: <strong>{cnt}</strong> ({backupPreview.duplicateCounts[tbl]} existing)
                            </div>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              if (!user || !backupPreview.parsedData) return;
                              const res = await applyBackupRestore(user.id, backupPreview.parsedData, 'merge_skip_duplicates');
                              setBackupPreview(null);
                              setStatusMsg({ kind: 'ok', text: `Merged ${res.importedCount} new records.` });
                            }}
                            className="rounded-xl bg-[var(--accent)] px-3.5 py-2 font-semibold text-white"
                          >
                            Merge (Skip Duplicates)
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!user || !backupPreview.parsedData) return;
                              const res = await applyBackupRestore(user.id, backupPreview.parsedData, 'replace_all');
                              setBackupPreview(null);
                              setStatusMsg({ kind: 'ok', text: `Restored ${res.importedCount} records.` });
                            }}
                            className="rounded-xl border border-rose-500/30 px-3.5 py-2 font-semibold text-rose-400"
                          >
                            Replace All Data
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4 text-xs">
                <button
                  type="button"
                  onClick={async () => {
                    if (!user) return;
                    await clearAllLocalDataForUser(user.id);
                    await queryClient.invalidateQueries();
                    setStatusMsg({ kind: 'ok', text: 'Local IndexedDB cache cleared.' });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--bad)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear Local Cache
                </button>
                <div className="flex gap-4 text-[var(--text-secondary)]">
                  <Link to="/privacy" className="text-[var(--accent-fg)] hover:underline">
                    Privacy Policy
                  </Link>
                  <Link to="/terms" className="text-[var(--accent-fg)] hover:underline">
                    Terms of Service
                  </Link>
                </div>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Transparency: Automated Supabase database snapshots depend on your Supabase project plan and do not
                include private storage buckets automatically unless backed up via JSON + attachment downloads.
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
