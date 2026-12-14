import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FileUp,
  FolderOpen,
  Lock,
  MessageSquare,
  Plus,
  Send,
  Shield,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { Badge, Card, EmptyState, ProgressBar } from '../../components/ui/Card';
import { useAuth } from '../../hooks/useAuth';
import { isSupabaseConfigured, supabase } from '../../lib/supabase/client';

interface WorkspaceRow {
  id: string;
  name: string;
  description: string;
  owner_id: string;
  myno_auto_participate: boolean;
}

interface WorkspaceMemberRow {
  id: string;
  user_id: string;
  role: 'owner' | 'admin' | 'member';
  can_view: boolean;
  can_edit: boolean;
  can_share: boolean;
  can_manage: boolean;
  display_name: string;
}

interface WorkspaceTaskRow {
  id: string;
  title: string;
  subject: string;
  priority: 'H' | 'M' | 'L';
  status: 'pending' | 'in_progress' | 'done';
  due_date: string | null;
}

interface WorkspaceGoalRow {
  id: string;
  title: string;
  target_value: number;
  current_value: number;
  unit: string;
}

interface WorkspaceMsgRow {
  id: string;
  sender_name: string;
  body: string;
  is_myno_summary: boolean;
  created_at: string;
}

interface WorkspaceFileRow {
  id: string;
  folder: string;
  category: string;
  file_name: string;
  current_version: number;
  created_at: string;
}

export function WorkspacePage() {
  const { user, profile } = useAuth();
  const [workspaces, setWorkspaces] = useState<WorkspaceRow[]>([]);
  const [activeWsId, setActiveWsId] = useState<string | null>(null);
  const [members, setMembers] = useState<WorkspaceMemberRow[]>([]);
  const [tasks, setTasks] = useState<WorkspaceTaskRow[]>([]);
  const [goals, setGoals] = useState<WorkspaceGoalRow[]>([]);
  const [messages, setMessages] = useState<WorkspaceMsgRow[]>([]);
  const [files, setFiles] = useState<WorkspaceFileRow[]>([]);
  const [newWsName, setNewWsName] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [chatText, setChatText] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'member'>('member');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<'overview' | 'tasks' | 'chat' | 'files' | 'members'>('overview');

  const loadWorkspaces = async () => {
    if (!supabase || !user) return;
    const { data } = await supabase.from('shared_workspaces').select('*').order('created_at', { ascending: false });
    const list = (data ?? []) as WorkspaceRow[];
    setWorkspaces(list);
    if (!activeWsId && list[0]) setActiveWsId(list[0].id);
  };

  useEffect(() => {
    void loadWorkspaces();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    if (!supabase || !activeWsId) return;
    const wsId = activeWsId;
    Promise.all([
      supabase.from('workspace_members').select('*').eq('workspace_id', wsId),
      supabase.from('workspace_tasks').select('*').eq('workspace_id', wsId).order('created_at', { ascending: false }),
      supabase.from('workspace_goals').select('*').eq('workspace_id', wsId),
      supabase.from('workspace_messages').select('*').eq('workspace_id', wsId).order('created_at', { ascending: true }),
      supabase.from('workspace_files').select('*').eq('workspace_id', wsId).order('created_at', { ascending: false }),
    ]).then(([m, t, g, msg, f]) => {
      setMembers((m.data ?? []) as WorkspaceMemberRow[]);
      setTasks((t.data ?? []) as WorkspaceTaskRow[]);
      setGoals((g.data ?? []) as WorkspaceGoalRow[]);
      setMessages((msg.data ?? []) as WorkspaceMsgRow[]);
      setFiles((f.data ?? []) as WorkspaceFileRow[]);
    });
  }, [activeWsId]);

  const activeWs = workspaces.find((w) => w.id === activeWsId) ?? null;

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user || !newWsName.trim()) return;
    const { data: ws, error } = await supabase
      .from('shared_workspaces')
      .insert({ name: newWsName.trim(), owner_id: user.id })
      .select('*')
      .single();
    if (error || !ws) {
      setStatusMsg(error?.message || 'Unable to create workspace.');
      return;
    }
    await supabase.from('workspace_members').insert({
      workspace_id: ws.id,
      user_id: user.id,
      role: 'owner',
      can_view: true,
      can_edit: true,
      can_share: true,
      can_manage: true,
      display_name: profile?.display_name || user.email || 'Owner',
    });
    setNewWsName('');
    setActiveWsId(ws.id);
    await loadWorkspaces();
  };

  const handleCreateSharedTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user || !activeWsId || !newTaskTitle.trim()) return;
    const { data } = await supabase
      .from('workspace_tasks')
      .insert({ workspace_id: activeWsId, created_by: user.id, title: newTaskTitle.trim() })
      .select('*')
      .single();
    if (data) setTasks((prev) => [data as WorkspaceTaskRow, ...prev]);
    setNewTaskTitle('');
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user || !activeWsId || !newGoalTitle.trim()) return;
    const { data } = await supabase
      .from('workspace_goals')
      .insert({ workspace_id: activeWsId, created_by: user.id, title: newGoalTitle.trim(), target_value: 100, current_value: 0 })
      .select('*')
      .single();
    if (data) setGoals((prev) => [...prev, data as WorkspaceGoalRow]);
    setNewGoalTitle('');
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user || !activeWsId || !chatText.trim()) return;
    const { data } = await supabase
      .from('workspace_messages')
      .insert({
        workspace_id: activeWsId,
        sender_id: user.id,
        sender_name: profile?.display_name || user.email?.split('@')[0] || 'Member',
        body: chatText.trim(),
      })
      .select('*')
      .single();
    if (data) setMessages((prev) => [...prev, data as WorkspaceMsgRow]);
    setChatText('');
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user || !activeWsId || !inviteEmail.trim()) return;
    const token = `WS-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
    const { error } = await supabase.from('workspace_invitations').insert({
      workspace_id: activeWsId,
      invited_email: inviteEmail.trim().toLowerCase(),
      role: inviteRole,
      token,
      invited_by: user.id,
      expires_at: new Date(Date.now() + 7 * 86400_000).toISOString(),
    });
    if (error) {
      setStatusMsg(error.message);
    } else {
      setStatusMsg(`Invitation created for ${inviteEmail.trim()} · Share token: ${token}`);
      setInviteEmail('');
    }
  };

  const handleUploadFile = async (file: File | undefined) => {
    if (!file || !supabase || !user || !activeWsId) return;
    const path = `${activeWsId}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const up = await supabase.storage.from('workspace-files').upload(path, file);
    if (up.error) {
      setStatusMsg(up.error.message);
      return;
    }
    const { data: rec } = await supabase
      .from('workspace_files')
      .insert({
        workspace_id: activeWsId,
        uploaded_by: user.id,
        file_name: file.name,
        mime_type: file.type || 'application/octet-stream',
        file_size_bytes: file.size,
        storage_path: path,
      })
      .select('*')
      .single();
    if (rec) setFiles((prev) => [rec as WorkspaceFileRow, ...prev]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Shared Workspaces</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Optional collaborative JEE prep groups. Private records, AI memories, and API keys never leak into shared spaces.
          </p>
        </div>

        <form onSubmit={handleCreateWorkspace} className="flex gap-2">
          <input
            value={newWsName}
            onChange={(e) => setNewWsName(e.target.value)}
            placeholder="New Shared Workspace name..."
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs"
          />
          <button
            type="submit"
            disabled={!isSupabaseConfigured || !newWsName.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Space
          </button>
        </form>
      </div>

      {!isSupabaseConfigured && (
        <Card className="border-amber-500/30 bg-amber-500/10 text-xs text-amber-200">
          Connect your live Supabase project first to create multi-user Shared Workspaces, invitations, and shared file buckets.
        </Card>
      )}

      {statusMsg && (
        <Card className="border-[var(--accent-electric)]/30 bg-[var(--accent-soft)] text-xs text-[var(--accent-cyan)]">
          {statusMsg}
        </Card>
      )}

      {workspaces.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="You are currently in your Private Personal Workspace"
            description="Every member's personal syllabus, mocks, and Myno memories remain isolated by default. Create a Shared Workspace above only when ready to collaborate."
          />
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {workspaces.map((ws) => (
              <button
                key={ws.id}
                type="button"
                onClick={() => setActiveWsId(ws.id)}
                className={`rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                  ws.id === activeWsId
                    ? 'border-[var(--accent-electric)] bg-[var(--accent-soft)] text-[var(--accent-cyan)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                }`}
              >
                {ws.name}
              </button>
            ))}
          </div>

          {activeWs && (
            <>
              <div className="flex flex-wrap gap-2">
                {(['overview', 'tasks', 'chat', 'files', 'members'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTab(t)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold capitalize ${
                      tab === t ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-card)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              {tab === 'overview' && (
                <div className="grid gap-5 lg:grid-cols-2">
                  <Card>
                    <div className="flex items-center justify-between">
                      <h2 className="font-display text-base font-bold">Shared Goals ({goals.length})</h2>
                      <Badge tone="accent">{members.length} members</Badge>
                    </div>
                    <form onSubmit={handleCreateGoal} className="mt-3 flex gap-2">
                      <input
                        value={newGoalTitle}
                        onChange={(e) => setNewGoalTitle(e.target.value)}
                        placeholder="Add shared milestone (e.g. Finish Irodov Ch 1–3)"
                        className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-1.5 text-xs"
                      />
                      <button type="submit" className="rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white">
                        Add
                      </button>
                    </form>
                    <div className="mt-4 space-y-3">
                      {goals.map((g) => {
                        const pct = g.target_value ? Math.min(100, Math.round((g.current_value / g.target_value) * 100)) : 0;
                        return (
                          <div key={g.id} className="space-y-1 text-xs">
                            <div className="flex justify-between font-medium">
                              <span>{g.title}</span>
                              <span className="font-mono-num">{pct}%</span>
                            </div>
                            <ProgressBar value={pct} />
                          </div>
                        );
                      })}
                    </div>
                  </Card>

                  <Card>
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-cyan)]">
                      <Sparkles className="h-4 w-4" />
                      Shared Myno Summary Policy
                    </div>
                    <p className="mt-2 text-xs text-[var(--text-secondary)]">
                      Shared Myno only inspects explicit workspace tasks, goals, files, and workspace discussions—never
                      personal user records, private memories, or individual Gemini keys.
                    </p>
                    <div className="mt-4 flex items-center gap-2 text-xs">
                      <Lock className="h-4 w-4 text-[var(--ok)]" />
                      <span>PostgreSQL RLS isolates all private member accounts automatically.</span>
                    </div>
                  </Card>
                </div>
              )}

              {tab === 'tasks' && (
                <Card>
                  <form onSubmit={handleCreateSharedTask} className="mb-4 flex gap-2">
                    <input
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="Add shared task..."
                      className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-xs"
                    />
                    <button type="submit" className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white">
                      Add Shared Task
                    </button>
                  </form>
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {tasks.map((t) => (
                      <div key={t.id} className="flex items-center justify-between py-2.5 text-xs">
                        <span className="flex items-center gap-2">
                          <CheckCircle2 className={`h-4 w-4 ${t.status === 'done' ? 'text-[var(--ok)]' : 'text-[var(--text-muted)]'}`} />
                          {t.title}
                        </span>
                        <Badge tone={t.priority === 'H' ? 'bad' : 'neutral'}>{t.status}</Badge>
                      </div>
                    ))}
                  </div>
                </Card>
              )}

              {tab === 'chat' && (
                <Card>
                  <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold">
                    <MessageSquare className="h-4 w-4 text-[var(--accent-cyan)]" />
                    Workspace Discussion
                  </h2>
                  <div className="max-h-80 space-y-2.5 overflow-y-auto pb-3">
                    {messages.map((m) => (
                      <div key={m.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-xs">
                        <div className="font-semibold text-[var(--accent-cyan)]">{m.sender_name}</div>
                        <div className="mt-1 text-[var(--text-primary)]">{m.body}</div>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleSendChat} className="mt-3 flex gap-2 border-t border-[var(--border-subtle)] pt-3">
                    <input
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="Message your shared study workspace..."
                      className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-xs"
                    />
                    <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white">
                      <Send className="h-3.5 w-3.5" />
                      Send
                    </button>
                  </form>
                </Card>
              )}

              {tab === 'files' && (
                <Card>
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="flex items-center gap-2 font-display text-base font-bold">
                      <FolderOpen className="h-4 w-4 text-[var(--accent-cyan)]" />
                      Shared Notes &amp; Resources
                    </h2>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white">
                      <FileUp className="h-3.5 w-3.5" />
                      Upload File
                      <input type="file" className="hidden" onChange={(e) => void handleUploadFile(e.target.files?.[0])} />
                    </label>
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)] text-xs">
                    {files.map((f) => (
                      <div key={f.id} className="flex items-center justify-between py-2.5">
                        <span>
                          <strong>{f.file_name}</strong> · {f.folder} / {f.category}
                        </span>
                        <Badge tone="neutral">v{f.current_version}</Badge>
                      </div>
                    ))}
                  </div>
                </Card>
              )}

              {tab === 'members' && (
                <Card className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Shield className="h-4 w-4 text-[var(--accent-cyan)]" />
                    <h2 className="font-display text-base font-bold">Members &amp; Role Invitations</h2>
                  </div>
                  <form onSubmit={handleInviteMember} className="flex flex-wrap gap-2">
                    <input
                      type="email"
                      required
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="Partner Google email..."
                      className="min-w-[220px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-xs"
                    />
                    <select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as 'admin' | 'member')}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-xs"
                    >
                      <option value="member">Member</option>
                      <option value="admin">Admin</option>
                    </select>
                    <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white">
                      <UserPlus className="h-3.5 w-3.5" />
                      Invite Member
                    </button>
                  </form>
                  <div className="divide-y divide-[var(--border-subtle)] text-xs">
                    {members.map((m) => (
                      <div key={m.id} className="flex items-center justify-between py-2.5">
                        <span className="font-medium">{m.display_name || m.user_id}</span>
                        <Badge tone={m.role === 'owner' ? 'accent' : 'neutral'}>{m.role}</Badge>
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
