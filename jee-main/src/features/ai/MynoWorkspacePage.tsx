import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Brain,
  CheckCircle2,
  History,
  MessageSquare,
  Plus,
  RotateCcw,
  Send,
  Settings,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Badge, Card, EmptyState } from '../../components/ui/Card';
import { MynoAiOrbitIcon } from '../../components/ui/BrandLogo';
import { useAuth } from '../../hooks/useAuth';
import { db } from '../../lib/offline/db';
import { mutateLocalAndEnqueue } from '../../lib/offline/syncEngine';
import { recordAiActionAndLog, undoAiAction } from '../../services/platformService';
import { fetchAiCredentialStatus, streamAiChat } from '../../services/aiService';
import type { AiMemoryItem, PracticeLog, StudySession, StudyTask } from '../../types/domain';
import { useQuery } from '@tanstack/react-query';

type MynoTab = 'workspace' | 'memory' | 'history' | 'preferences';

const SAMPLE_COMMANDS = [
  'Log 2 hours of Physics today',
  'I solved 60 Physics questions from Electrostatics today: 42 correct, 12 incorrect and 6 skipped',
  'Add task Revise Chemical Bonding tomorrow',
  'Undo the last change',
];

export function MynoWorkspacePage() {
  const { user, profile } = useAuth();
  const [tab, setTab] = useState<MynoTab>('workspace');
  const [commandInput, setCommandInput] = useState('');
  const [messages, setMessages] = useState<Array<{ id: string; role: 'user' | 'model'; text: string }>>([]);
  const [busy, setBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    summary: string;
    execute: () => Promise<void>;
  } | null>(null);

  // Memory form
  const [memCat, setMemCat] = useState<AiMemoryItem['category']>('goal');
  const [memText, setMemText] = useState('');

  // Smart Permission & Personality controls (strictly text-only — no voice)
  const [personality, setPersonality] = useState<'balanced' | 'strict' | 'supportive' | 'analytical'>('balanced');
  const [autoExecuteRoutine, setAutoExecuteRoutine] = useState(true);
  const [requireConfirmMajor, setRequireConfirmMajor] = useState(true);

  const { data: credStatus } = useQuery({
    queryKey: ['ai-credentials', user?.id],
    queryFn: fetchAiCredentialStatus,
    enabled: Boolean(user),
    retry: false,
  });

  const memories = useLiveQuery(
    async () => (user ? db.ai_memories.where('user_id').equals(user.id).and((m) => !m.deleted_at).toArray() : []),
    [user?.id],
  );
  const actions = useLiveQuery(
    async () =>
      user ? db.ai_action_history.where('user_id').equals(user.id).reverse().sortBy('created_at') : [],
    [user?.id],
  );

  const runCommandOrChat = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || !user || busy) return;
    setMessages((m) => [...m, { id: crypto.randomUUID(), role: 'user', text }]);
    setCommandInput('');
    setBusy(true);

    try {
      // 1. Undo intent
      if (/^undo\b/i.test(text)) {
        const latest = (actions ?? []).find((a) => a.status === 'executed');
        if (!latest) {
          setMessages((m) => [
            ...m,
            { id: crypto.randomUUID(), role: 'model', text: 'There are no executed Myno actions available to undo.' },
          ]);
        } else {
          await undoAiAction(user.id, latest.id);
          setMessages((m) => [
            ...m,
            { id: crypto.randomUUID(), role: 'model', text: `Undone: "${latest.summary}". Original record state restored.` },
          ]);
        }
        return;
      }

      // 2. Deterministic Practice command: "I solved 60 Physics questions from Electrostatics today: 42 correct, 12 incorrect..."
      const pracMatch = text.match(/solved\s+(\d+)\s+(Physics|Chemistry|Mathematics|Maths)\s+questions?\s+from\s+([A-Za-z0-9\s&-]{2,45})/i);
      if (pracMatch) {
        const attempted = Number(pracMatch[1]);
        const subjectRaw = pracMatch[2];
        const subject = /maths/i.test(subjectRaw) ? 'Mathematics' : (subjectRaw.charAt(0).toUpperCase() + subjectRaw.slice(1).toLowerCase()) as PracticeLog['subject'];
        const chapter = pracMatch[3].replace(/\s+today.*$/i, '').trim();
        const correct = Number(text.match(/(\d+)\s+correct/i)?.[1] ?? Math.round(attempted * 0.7));
        const incorrect = Number(text.match(/(\d+)\s+incorrect/i)?.[1] ?? Math.max(0, attempted - correct));
        const unattempted = Math.max(0, attempted - correct - incorrect);
        const id = crypto.randomUUID();
        const row: PracticeLog = {
          id,
          user_id: user.id,
          subject,
          chapter_name: chapter,
          topic_name: '',
          practice_date: new Date().toISOString().slice(0, 10),
          source: 'Self-Practice',
          relevance: 'JEE Main',
          difficulty: 'Mixed',
          attempted,
          correct,
          incorrect,
          unattempted,
          time_spent_minutes: Math.round(attempted * 1.5),
          notes: 'Logged via Myno AI natural command',
          version: 1,
          updated_at: new Date().toISOString(),
          deleted_at: null,
        };

        const exec = async () => {
          await recordAiActionAndLog({
            userId: user.id,
            actionType: 'log_practice',
            targetTable: 'practice_logs',
            targetRecordId: id,
            summary: `Logged ${attempted} ${subject} Qs (${chapter}: ${correct}✓/${incorrect}✗)`,
            previousSnapshot: null,
            newSnapshot: row as unknown as Record<string, unknown>,
            operation: 'upsert',
          });
          setMessages((m) => [
            ...m,
            {
              id: crypto.randomUUID(),
              role: 'model',
              text: `Executed (Audit Logged): Recorded ${attempted} ${subject} questions in ${chapter} (${correct} correct, ${incorrect} incorrect, ${unattempted} skipped). Use "Undo" or Action History to revert anytime.`,
            },
          ]);
        };

        if (autoExecuteRoutine) {
          await exec();
        } else {
          setPendingConfirm({ summary: `Log ${attempted} ${subject} questions in ${chapter}`, execute: exec });
        }
        return;
      }

      // 3. Deterministic Study log: "Log 2 hours of Physics today"
      const studyMatch = text.match(/log\s+(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\s+of\s+(Physics|Chemistry|Mathematics|Maths)/i);
      if (studyMatch) {
        const qty = Number(studyMatch[1]);
        const isMin = /^m/i.test(studyMatch[2]);
        const seconds = Math.round(qty * (isMin ? 60 : 3600));
        const subRaw = studyMatch[3];
        const subject = /maths/i.test(subRaw) ? 'Mathematics' : subRaw.charAt(0).toUpperCase() + subRaw.slice(1).toLowerCase();
        const ended = new Date();
        const started = new Date(ended.getTime() - seconds * 1000);
        const id = crypto.randomUUID();
        const session: StudySession = {
          id,
          user_id: user.id,
          subject,
          chapter_id: null,
          chapter_name: '',
          study_type: 'Study',
          mode: 'manual',
          started_at: started.toISOString(),
          ended_at: ended.toISOString(),
          duration_seconds: seconds,
          notes: 'Logged via Myno AI command',
          is_manual: true,
          client_op_id: crypto.randomUUID(),
          version: 1,
          updated_at: ended.toISOString(),
          deleted_at: null,
        };

        const exec = async () => {
          await recordAiActionAndLog({
            userId: user.id,
            actionType: 'log_study_session',
            targetTable: 'study_sessions',
            targetRecordId: id,
            summary: `Logged ${Math.round(seconds / 60)}m of ${subject} study`,
            previousSnapshot: null,
            newSnapshot: session as unknown as Record<string, unknown>,
            operation: 'upsert',
          });
          setMessages((m) => [
            ...m,
            {
              id: crypto.randomUUID(),
              role: 'model',
              text: `Executed (Audit Logged): Added ${Math.round(seconds / 60)} minutes of ${subject} study to today's log.`,
            },
          ]);
        };

        if (autoExecuteRoutine) {
          await exec();
        } else {
          setPendingConfirm({ summary: `Log ${Math.round(seconds / 60)}m of ${subject} study`, execute: exec });
        }
        return;
      }

      // 4. Deterministic Add Task: "Add task <title>"
      const taskMatch = text.match(/^(?:add|create)\s+task\s+(.+)$/i);
      if (taskMatch) {
        const title = taskMatch[1].trim();
        const id = crypto.randomUUID();
        const task: StudyTask = {
          id,
          user_id: user.id,
          title,
          subject: 'General',
          chapter_name: '',
          priority: 'M',
          status: 'pending',
          due_date: new Date().toISOString().slice(0, 10),
          scheduled_start: null,
          estimated_minutes: 45,
          actual_minutes: null,
          is_recurring: false,
          recurrence_rule: null,
          last_completed_date: null,
          notes: 'Created via Myno AI',
          sort_order: Date.now(),
          source: 'myno_ai',
          version: 1,
          updated_at: new Date().toISOString(),
          deleted_at: null,
        };
        const exec = async () => {
          await recordAiActionAndLog({
            userId: user.id,
            actionType: 'add_task',
            targetTable: 'tasks',
            targetRecordId: id,
            summary: `Added task: "${title}"`,
            previousSnapshot: null,
            newSnapshot: task as unknown as Record<string, unknown>,
            operation: 'upsert',
          });
          setMessages((m) => [
            ...m,
            { id: crypto.randomUUID(), role: 'model', text: `Executed (Audit Logged): Added task "${title}" to your planner.` },
          ]);
        };
        if (autoExecuteRoutine) {
          await exec();
        } else {
          setPendingConfirm({ summary: `Add planner task "${title}"`, execute: exec });
        }
        return;
      }

      // 5. Fallback to streaming Gemini Mentor via Edge Function using user BYOK key + Myno Memories
      if (!credStatus?.configured) {
        setMessages((m) => [
          ...m,
          {
            id: crypto.randomUUID(),
            role: 'model',
            text: 'No personal Gemini API key is saved yet. Quick structured commands (study logs, practice logs, tasks, undo) work automatically; for conversational mentoring add your Gemini key in Settings -> Myno AI.',
          },
        ]);
        return;
      }

      const aiMsgId = crypto.randomUUID();
      setMessages((m) => [...m, { id: aiMsgId, role: 'model', text: '' }]);
      const memContext = (memories ?? []).map((mem) => `[${mem.category}] ${mem.content}`).join(' | ');
      const contextSummary = `User: ${profile?.display_name || 'Aspirant'} | Personality: ${personality} | Long-term Memories: ${memContext || 'none'}`;

      await streamAiChat({
        mode: 'mentor',
        messages: [{ role: 'user', text }],
        contextSummary,
        allowedSections: ['study', 'syllabus', 'tests', 'practice', 'mistakes', 'backlog', 'planner'],
        onChunk: (acc) => {
          setMessages((m) => m.map((msg) => (msg.id === aiMsgId ? { ...msg, text: acc } : msg)));
        },
      });
    } catch (err) {
      setMessages((m) => [
        ...m,
        { id: crypto.randomUUID(), role: 'model', text: err instanceof Error ? err.message : 'Myno AI action failed.' },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !memText.trim()) return;
    const item: AiMemoryItem = {
      id: crypto.randomUUID(),
      user_id: user.id,
      category: memCat,
      content: memText.trim(),
      source: 'user',
      version: 1,
      updated_at: new Date().toISOString(),
      deleted_at: null,
    };
    await mutateLocalAndEnqueue(user.id, 'ai_memories', item.id, 'upsert', item as unknown as Record<string, unknown>);
    setMemText('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <MynoAiOrbitIcon size={32} />
          <div>
            <h1 className="font-display text-2xl font-bold">Myno AI Workspace</h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Text-only JEE preparation assistant, auditable action layer with Undo, and editable long-term memory.
            </p>
          </div>
        </div>
        <Badge tone={credStatus?.configured ? 'ok' : 'warn'}>
          {credStatus?.configured ? `BYOK Active (${credStatus.credential?.selected_model})` : 'Gemini BYOK Not Set'}
        </Badge>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'workspace', label: 'Command & Analysis', icon: MessageSquare },
            { id: 'memory', label: `Memory (${memories?.length ?? 0})`, icon: Brain },
            { id: 'history', label: `Action Audit & Undo (${actions?.length ?? 0})`, icon: History },
            { id: 'preferences', label: 'Smart Permissions', icon: Settings },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
                tab === t.id
                  ? 'border-[var(--accent-electric)] bg-[var(--accent-soft)] text-[var(--accent-cyan)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'workspace' && (
        <div className="space-y-4">
          {pendingConfirm && (
            <Card className="border-amber-500/35 bg-amber-500/10">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <span>
                  <strong>Confirmation required:</strong> {pendingConfirm.summary}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingConfirm(null)}
                    className="rounded-lg border border-[var(--border-subtle)] px-3 py-1"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const fn = pendingConfirm.execute;
                      setPendingConfirm(null);
                      await fn();
                    }}
                    className="rounded-lg bg-[var(--accent)] px-3 py-1 font-semibold text-white"
                  >
                    Approve &amp; Execute
                  </button>
                </div>
              </div>
            </Card>
          )}

          <Card>
            <div className="min-h-[300px] max-h-[460px] space-y-3 overflow-y-auto pb-4">
              {messages.length === 0 ? (
                <div className="space-y-4 py-6 text-center">
                  <p className="text-sm text-[var(--text-secondary)]">
                    Run structured commands or ask Myno for preparation analysis based on your verified records:
                  </p>
                  <div className="mx-auto grid max-w-2xl gap-2 sm:grid-cols-2">
                    {SAMPLE_COMMANDS.map((cmd) => (
                      <button
                        key={cmd}
                        type="button"
                        onClick={() => void runCommandOrChat(cmd)}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2.5 text-left text-xs hover:border-[var(--accent-electric)]"
                      >
                        <Sparkles className="mr-1.5 inline h-3 w-3 text-[var(--accent-cyan)]" />
                        {cmd}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm ${
                        m.role === 'user'
                          ? 'bg-[var(--accent)] text-white'
                          : 'border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                      }`}
                    >
                      {m.text || '...'}
                    </div>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runCommandOrChat(commandInput);
              }}
              className="mt-3 flex gap-2 border-t border-[var(--border-subtle)] pt-3"
            >
              <input
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder="Type a command or preparation question for Myno (text-only)..."
                className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                disabled={busy || !commandInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                Send
              </button>
            </form>
          </Card>
        </div>
      )}

      {tab === 'memory' && (
        <div className="space-y-4">
          <Card>
            <h2 className="font-display text-base font-bold">Long-Term Myno Memory</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Store preparation preferences, subject strengths/weaknesses, and coaching routines. Supabase remains the source of truth for actual scores and progress.
            </p>
            <form onSubmit={handleAddMemory} className="mt-4 flex flex-wrap gap-2">
              <select
                value={memCat}
                onChange={(e) => setMemCat(e.target.value as AiMemoryItem['category'])}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-xs"
              >
                <option value="goal">Goal</option>
                <option value="strength">Strength</option>
                <option value="weakness">Weakness</option>
                <option value="routine">Routine</option>
                <option value="preference">Preference</option>
                <option value="decision">Decision</option>
              </select>
              <input
                value={memText}
                onChange={(e) => setMemText(e.target.value)}
                placeholder="e.g. Avoid scheduling heavy Calculus after 9 PM"
                className="min-w-[240px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Save Memory
              </button>
            </form>
          </Card>

          <div className="space-y-2">
            {(memories ?? []).map((mem) => (
              <Card key={mem.id} padding="p-3.5">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <Badge tone="accent">{mem.category}</Badge>
                    <span className="text-[var(--text-primary)]">{mem.content}</span>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete memory"
                    onClick={() =>
                      user &&
                      void mutateLocalAndEnqueue(
                        user.id,
                        'ai_memories',
                        mem.id,
                        'delete',
                        mem as unknown as Record<string, unknown>,
                      )
                    }
                    className="text-[var(--text-muted)] hover:text-[var(--bad)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === 'history' && (
        <Card>
          <h2 className="mb-3 font-display text-base font-bold">Auditable AI Action History &amp; Undo</h2>
          {(actions ?? []).length === 0 ? (
            <EmptyState
              icon={<History className="h-5 w-5" />}
              title="No Myno actions logged yet"
              description="Every study log, practice update, or task executed by Myno appears here with instant 1-click Undo."
            />
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {(actions ?? []).map((act) => (
                <div key={act.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                  <div>
                    <div className="font-semibold text-[var(--text-primary)]">{act.summary}</div>
                    <div className="text-[var(--text-muted)]">
                      {new Date(act.created_at).toLocaleString()} · {act.target_table} ·{' '}
                      <span className={act.status === 'undone' ? 'text-amber-300' : 'text-emerald-400'}>
                        {act.status}
                      </span>
                    </div>
                  </div>
                  {act.status === 'executed' && user && (
                    <button
                      type="button"
                      onClick={() => void undoAiAction(user.id, act.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 font-medium hover:border-[var(--border-strong)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Undo
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === 'preferences' && (
        <Card className="space-y-4">
          <h2 className="font-display text-base font-bold">Myno Personality &amp; Smart Action Permissions</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="text-[var(--text-secondary)]">Mentoring Personality</span>
              <select
                value={personality}
                onChange={(e) => setPersonality(e.target.value as typeof personality)}
                className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
              >
                <option value="balanced">Balanced Mentor (Default)</option>
                <option value="analytical">Analytical &amp; Evidence-Focused</option>
                <option value="strict">Direct &amp; Accountability-Driven</option>
                <option value="supportive">Supportive &amp; Encouraging</option>
              </select>
            </label>
          </div>
          <div className="space-y-2.5 text-xs">
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={autoExecuteRoutine}
                onChange={(e) => setAutoExecuteRoutine(e.target.checked)}
              />
              <span>Auto-execute routine reversible actions (study logs, ordinary practice entries, simple tasks) with Undo audit</span>
            </label>
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={requireConfirmMajor}
                onChange={(e) => setRequireConfirmMajor(e.target.checked)}
              />
              <span>Always require explicit approval before target changes, major schedule shifts, deletions, or security changes</span>
            </label>
            <p className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--ok)]" /> Text-only mode enforced (no voice input or audio playback).
            </p>
          </div>
        </Card>
      )}
    </div>
  );
}
