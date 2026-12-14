import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Badge, Card, EmptyState } from '../../components/ui/Card';
import { useAuth } from '../../hooks/useAuth';
import { db } from '../../lib/offline/db';
import { fetchCalendarStatus, syncCalendarEvents } from '../../services/calendarService';

export function CalendarPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const tz = profile?.timezone || 'Asia/Kolkata';
  const today = new Date().toISOString().slice(0, 10);

  const [includeHistorical, setIncludeHistorical] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const { data: calStatus, refetch } = useQuery({
    queryKey: ['calendar-status', user?.id],
    queryFn: fetchCalendarStatus,
    enabled: Boolean(user && navigator.onLine),
    retry: false,
  });

  const tasks = useLiveQuery(
    async () => (user ? db.tasks.where('user_id').equals(user.id).and((t) => !t.deleted_at).toArray() : []),
    [user?.id],
  );
  const tests = useLiveQuery(
    async () => (user ? db.tests.where('user_id').equals(user.id).and((t) => !t.deleted_at).toArray() : []),
    [user?.id],
  );
  const revisions = useLiveQuery(
    async () => (user ? db.revision_schedules.where('user_id').equals(user.id).and((r) => !r.deleted_at).toArray() : []),
    [user?.id],
  );

  // One-way CanonEvent -> Google Calendar candidate events (unscheduled tasks stay in CanonEvent only)
  const scheduledItems = useMemo(() => {
    const out: Array<{
      entityType: 'task' | 'test' | 'revision';
      entityId: string;
      title: string;
      date: string;
      startIso?: string;
      endIso?: string;
      allDay: boolean;
      description: string;
      status: string;
    }> = [];

    for (const t of tasks ?? []) {
      if (!t.due_date) continue;
      if (!includeHistorical && t.due_date < today) continue;
      const startTime = t.scheduled_start || '09:00';
      const startDateTime = `${t.due_date}T${startTime}:00+05:30`;
      const endMs = Date.parse(startDateTime) + t.estimated_minutes * 60_000;
      const endDateTime = !Number.isNaN(endMs) ? new Date(endMs).toISOString() : undefined;
      out.push({
        entityType: 'task',
        entityId: t.id,
        title: `[CanonEvent] ${t.title}`,
        date: t.due_date,
        startIso: startDateTime,
        endIso: endDateTime,
        allDay: !t.scheduled_start,
        description: `Subject: ${t.subject || 'General'} · Priority: ${t.priority} · Est: ${t.estimated_minutes}m`,
        status: t.status === 'done' ? 'Completed' : 'Scheduled',
      });
    }

    for (const tst of tests ?? []) {
      if (!includeHistorical && tst.test_date < today) continue;
      out.push({
        entityType: 'test',
        entityId: tst.id,
        title: `[Mock Test] ${tst.name} (${tst.exam_type})`,
        date: tst.test_date,
        allDay: true,
        description: `Source: ${tst.source} · Scope: ${tst.test_scope}`,
        status: tst.is_draft ? 'Upcoming' : 'Logged',
      });
    }

    for (const rev of revisions ?? []) {
      if (!includeHistorical && rev.due_date < today) continue;
      out.push({
        entityType: 'revision',
        entityId: rev.id,
        title: `[Revision] ${rev.title} (${rev.subject})`,
        date: rev.due_date,
        allDay: true,
        description: `Spaced repetition #${rev.repetition_count + 1}`,
        status: rev.status,
      });
    }

    return out.sort((a, b) => a.date.localeCompare(b.date));
  }, [includeHistorical, revisions, tasks, tests, today]);

  const handleOneWaySync = async () => {
    setSyncMsg(null);
    setSyncing(true);
    try {
      const res = await syncCalendarEvents(
        scheduledItems.map((it) => ({ ...it, timezone: tz })),
      );
      setSyncMsg(`Synchronized ${res.synced ?? 0} scheduled CanonEvent item(s) to Google Calendar.`);
      await refetch();
    } catch (err) {
      setSyncMsg(err instanceof Error ? err.message : 'Calendar synchronization failed.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Calendar &amp; One-Way Sync</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            CanonEvent is the source of truth. Scheduled tasks, mocks, and revisions push one-way to Google Calendar when connected.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/app/settings?tab=integrations')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-medium hover:border-[var(--border-strong)]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Calendar Settings
          </button>
          <button
            type="button"
            disabled={!calStatus?.connected || syncing || scheduledItems.length === 0}
            onClick={() => void handleOneWaySync()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Pushing Events...' : 'Sync Scheduled Items Now'}
          </button>
        </div>
      </div>

      {/* Honest Integration Status */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {calStatus?.connected ? (
              <CheckCircle2 className="h-5 w-5 text-[var(--ok)]" />
            ) : (
              <AlertCircle className="h-5 w-5 text-amber-300" />
            )}
            <div className="text-xs">
              <div className="font-semibold text-[var(--text-primary)]">
                {calStatus?.connected
                  ? `Connected to Google Calendar (${calStatus.connection?.google_email})`
                  : calStatus?.providerConfigured
                    ? 'Google Calendar disconnected (separate from Google Sign-In)'
                    : 'Google Calendar OAuth credentials not configured on Supabase Edge Functions yet'}
              </div>
              <div className="text-[var(--text-muted)]">
                Target Calendar: {calStatus?.connection?.selected_calendar_name || 'primary'} · Direction: CanonEvent → Google Calendar (one-way)
              </div>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={includeHistorical}
              onChange={(e) => setIncludeHistorical(e.target.checked)}
            />
            Include historical scheduled records
          </label>
        </div>

        {syncMsg && (
          <div className="mt-3 rounded-xl border border-[var(--accent-electric)]/30 bg-[var(--accent-soft)] px-3.5 py-2 text-xs text-[var(--accent-cyan)]">
            {syncMsg}
          </div>
        )}
      </Card>

      {/* Scheduled Queue */}
      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-base font-bold">Scheduled CanonEvent Timeline ({scheduledItems.length})</h2>
          <span className="text-xs text-[var(--text-muted)]">Unscheduled tasks stay inside CanonEvent only</span>
        </div>

        {scheduledItems.length === 0 ? (
          <EmptyState
            icon={<Calendar className="h-5 w-5" />}
            title="No scheduled items in this window"
            description="Give tasks a due date in Planner or schedule a mock test to view them on the timeline."
          />
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {scheduledItems.map((it) => (
              <div key={`${it.entityType}-${it.entityId}`} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--text-primary)]">{it.title}</div>
                  <div className="mt-0.5 text-[var(--text-secondary)]">
                    {it.date} · {it.description}
                  </div>
                </div>
                <Badge tone={it.entityType === 'test' ? 'warn' : it.entityType === 'revision' ? 'accent' : 'neutral'}>
                  {it.status}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
