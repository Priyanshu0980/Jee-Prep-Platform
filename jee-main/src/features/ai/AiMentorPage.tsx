import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ImagePlus,
  Send,
  Settings,
  Sparkles,
  Square,
} from 'lucide-react';
import { Badge, Card } from '../../components/ui/Card';
import { useAuth } from '../../hooks/useAuth';
import { db } from '../../lib/offline/db';
import { mutateLocalAndEnqueue } from '../../lib/offline/syncEngine';
import {
  aggregateStudyHoursByDay,
  computeChapterMastery,
  computePracticeAccuracy,
  computeTestAnalytics,
  toLocalDateKey,
} from '../../lib/analytics/calculations';
import { fetchAiCredentialStatus, streamAiChat } from '../../services/aiService';
import type { AiAllowedContext, AiMode, StudyTask } from '../../types/domain';
import { useQuery } from '@tanstack/react-query';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  isError?: boolean;
}

const MODE_CONFIG: Array<{ id: AiMode; label: string; desc: string; prompts: string[]; icon: React.ReactNode }> = [
  {
    id: 'mentor',
    label: 'JEE Mentor',
    desc: 'Overall diagnosis across study consistency, syllabus, mocks, and backlog',
    prompts: ['Diagnose my weakest preparation bottlenecks right now', 'What should I focus on this week?'],
    icon: <Sparkles className="h-4 w-4" />,
  },
  {
    id: 'test_analyst',
    label: 'Test Analyst',
    desc: 'Subject accuracy, attempt efficiency, and mock trend breakdown',
    prompts: ['Analyze my latest mock test performance and accuracy gaps', 'Compare my Physics vs Chemistry vs Maths trend'],
    icon: <BarChart3 className="h-4 w-4" />,
  },
  {
    id: 'planner',
    label: 'Study Planner',
    desc: 'Generates time-blocked plans with approval before editing tasks',
    prompts: ['Build a balanced 6-hour study plan for today based on my backlogs and due mistakes', 'Break down my top backlog into 45-minute sessions'],
    icon: <Calendar className="h-4 w-4" />,
  },
  {
    id: 'doubt',
    label: 'Doubt Assistant',
    desc: 'Step-by-step Physics, Chemistry & Maths explanations (supports images)',
    prompts: ['Explain when angular momentum is conserved in rolling motion', 'Walk me through SN1 vs SN2 stereochemistry step by step'],
    icon: <BookOpen className="h-4 w-4" />,
  },
];

export function AiMentorPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const tz = profile?.timezone || 'Asia/Kolkata';
  const todayKey = toLocalDateKey(new Date(), tz);

  const [mode, setMode] = useState<AiMode>('mentor');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string>('');
  const [contextPerms, setContextPerms] = useState<AiAllowedContext>({
    study: true,
    syllabus: true,
    tests: true,
    practice: true,
    mistakes: true,
    backlog: true,
    planner: true,
  });
  const [proposedTaskTitle, setProposedTaskTitle] = useState('');
  const [taskApprovedToast, setTaskApprovedToast] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  const { data: credStatus, isLoading: credLoading, error: credError } = useQuery({
    queryKey: ['ai-credentials', user?.id],
    queryFn: fetchAiCredentialStatus,
    enabled: Boolean(user),
    retry: false,
  });

  const sessions = useLiveQuery(
    async () => (user ? db.study_sessions.where('user_id').equals(user.id).and((s) => !s.deleted_at).toArray() : []),
    [user?.id],
  );
  const chapters = useLiveQuery(
    async () => (user ? db.syllabus_chapters.where('user_id').equals(user.id).and((c) => !c.deleted_at).toArray() : []),
    [user?.id],
  );
  const progressRows = useLiveQuery(
    async () => (user ? db.chapter_progress.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray() : []),
    [user?.id],
  );
  const tests = useLiveQuery(
    async () => (user ? db.tests.where('user_id').equals(user.id).and((t) => !t.deleted_at).toArray() : []),
    [user?.id],
  );
  const papers = useLiveQuery(
    async () => (user ? db.test_papers.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray() : []),
    [user?.id],
  );
  const practiceLogs = useLiveQuery(
    async () => (user ? db.practice_logs.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray() : []),
    [user?.id],
  );
  const mistakes = useLiveQuery(
    async () => (user ? db.mistakes.where('user_id').equals(user.id).and((m) => !m.deleted_at).toArray() : []),
    [user?.id],
  );
  const backlogs = useLiveQuery(
    async () => (user ? db.backlog_items.where('user_id').equals(user.id).and((b) => !b.deleted_at).toArray() : []),
    [user?.id],
  );
  const tasks = useLiveQuery(
    async () => (user ? db.tasks.where('user_id').equals(user.id).and((t) => !t.deleted_at).toArray() : []),
    [user?.id],
  );

  /**
   * Builds minimized, deterministic context ONLY for sections permitted by the user.
   */
  const { contextSummary, allowedSections, dataFacts } = useMemo(() => {
    const lines: string[] = [];
    const sections: string[] = [];
    const facts: string[] = [];

    lines.push(`Student: ${profile?.display_name || 'Aspirant'} | Target: JEE ${profile?.target_year || 2028} (${profile?.prep_type || 'Dropper'}) | Today: ${todayKey}`);

    if (contextPerms.study) {
      sections.push('study');
      const byDay = aggregateStudyHoursByDay(sessions ?? [], tz);
      const todayHrs = ((byDay[todayKey]?.totalSeconds ?? 0) / 3600).toFixed(1);
      let weekSec = 0;
      for (let i = 0; i < 7; i++) {
        const k = toLocalDateKey(new Date(Date.now() - i * 86400_000), tz);
        weekSec += byDay[k]?.totalSeconds ?? 0;
      }
      const weekHrs = (weekSec / 3600).toFixed(1);
      lines.push(`STUDY: Today ${todayHrs}h (Goal ${profile?.daily_study_goal_hours ?? 10}h), Last 7d ${weekHrs}h.`);
      facts.push(`${weekHrs}h studied (7d)`);
    }

    if (contextPerms.syllabus) {
      sections.push('syllabus');
      const progMap = new Map((progressRows ?? []).map((p) => [p.chapter_id, p]));
      const bySub = (['Physics', 'Chemistry', 'Mathematics'] as const).map((sub) => {
        const chs = (chapters ?? []).filter((c) => c.subject === sub);
        const avg = chs.length
          ? Math.round(chs.reduce((a, c) => a + (progMap.get(c.id) ? computeChapterMastery(progMap.get(c.id)!).score : 0), 0) / chs.length)
          : 0;
        const weak = chs
          .filter((c) => {
            const p = progMap.get(c.id);
            return p && (p.weakness_level === 'high' || computeChapterMastery(p).derivedStatus === 'needs_improvement');
          })
          .map((c) => c.name)
          .slice(0, 4);
        return `${sub}: ${avg}% mastery${weak.length ? ` (weak: ${weak.join(', ')})` : ''}`;
      });
      lines.push(`SYLLABUS: ${bySub.join(' | ')}`);
      facts.push(`${chapters?.length ?? 0} syllabus chapters`);
    }

    if (contextPerms.tests) {
      sections.push('tests');
      const scored = (tests ?? [])
        .filter((t) => !t.is_draft && t.marks_obtained !== null)
        .sort((a, b) => (a.test_date < b.test_date ? 1 : -1))
        .slice(0, 5);
      if (scored.length) {
        const summaries = scored.map((t) => {
          const an = computeTestAnalytics(t, papers ?? []);
          return `${t.name} (${t.exam_type}, ${t.test_date}): ${an.totalMarksObtained}/${an.totalMaxMarks} (${an.percentage}%, acc ${an.accuracyPct ?? 'n/a'}%)`;
        });
        lines.push(`TESTS (recent ${scored.length}): ${summaries.join(' ; ')}`);
      } else {
        lines.push('TESTS: No scored mock tests logged yet.');
      }
      facts.push(`${scored.length} scored mock(s)`);
    }

    if (contextPerms.practice) {
      sections.push('practice');
      const acc = computePracticeAccuracy(practiceLogs ?? []);
      lines.push(`PRACTICE: ${acc.attempted} Qs attempted, ${acc.accuracyPct}% accuracy.`);
      facts.push(`${acc.attempted} practice Qs`);
    }

    if (contextPerms.mistakes) {
      sections.push('mistakes');
      const openM = (mistakes ?? []).filter((m) => m.status !== 'reattempted_ok');
      lines.push(
        `MISTAKES: ${openM.length} open mistakes. Top recent: ${openM
          .slice(0, 4)
          .map((m) => `${m.subject}/${m.chapter_name} (${m.category})`)
          .join(', ') || 'none'}.`,
      );
      facts.push(`${openM.length} open mistakes`);
    }

    if (contextPerms.backlog) {
      sections.push('backlog');
      const openB = (backlogs ?? [])
        .filter((b) => b.status !== 'completed')
        .sort((a, b) => b.computed_priority_score - a.computed_priority_score);
      lines.push(
        `BACKLOG: ${openB.length} open. Top: ${openB
          .slice(0, 4)
          .map((b) => `${b.title} (score ${b.computed_priority_score})`)
          .join(', ') || 'none'}.`,
      );
      facts.push(`${openB.length} open backlog`);
    }

    if (contextPerms.planner) {
      sections.push('planner');
      const pending = (tasks ?? []).filter((t) => t.status === 'pending');
      lines.push(
        `PLANNER: ${pending.length} pending tasks (${pending
          .slice(0, 5)
          .map((t) => t.title)
          .join('; ') || 'none'}).`,
      );
      facts.push(`${pending.length} pending tasks`);
    }

    return {
      contextSummary: lines.join('\n'),
      allowedSections: sections,
      dataFacts: facts,
    };
  }, [backlogs, chapters, contextPerms, mistakes, papers, practiceLogs, profile, progressRows, sessions, tasks, tests, todayKey, tz]);

  const handleImagePick = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const comma = res.indexOf(',');
      if (comma > -1) {
        setImageBase64(res.slice(comma + 1));
        setImageMimeType(file.type || 'image/png');
        setImageName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const sendMessage = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || streaming) return;

    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: 'user', text: trimmed };
    const aiMsgId = crypto.randomUUID();
    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, { id: aiMsgId, role: 'model', text: '' }]);
    setInput('');
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const finalText = await streamAiChat({
        mode,
        messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        contextSummary,
        allowedSections,
        imageBase64: mode === 'doubt' ? imageBase64 : null,
        imageMimeType: mode === 'doubt' ? imageMimeType : null,
        signal: controller.signal,
        onChunk: (acc) => {
          setMessages((prev) => prev.map((m) => (m.id === aiMsgId ? { ...m, text: acc } : m)));
        },
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === aiMsgId ? { ...m, text: finalText || 'Empty response received.' } : m)),
      );
      setImageBase64(null);
      setImageMimeType(null);
      setImageName('');
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      setMessages((prev) =>
        prev.map((m) =>
          m.id === aiMsgId
            ? {
                ...m,
                text: isAbort
                  ? 'Generation cancelled.'
                  : err instanceof Error
                    ? err.message
                    : 'AI request failed.',
                isError: !isAbort,
              }
            : m,
        ),
      );
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const handleApprovePlannerTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !proposedTaskTitle.trim()) return;
    const id = crypto.randomUUID();
    const row: StudyTask = {
      id,
      user_id: user.id,
      title: proposedTaskTitle.trim(),
      subject: '',
      chapter_name: '',
      priority: 'M',
      status: 'pending',
      due_date: todayKey,
      scheduled_start: null,
      estimated_minutes: 45,
      actual_minutes: null,
      is_recurring: false,
      recurrence_rule: null,
      last_completed_date: null,
      notes: 'Approved from AI Planner suggestion',
      sort_order: (tasks?.length ?? 0) + 1,
      source: 'ai_approved',
      version: 1,
      updated_at: new Date().toISOString(),
      deleted_at: null,
    };
    await mutateLocalAndEnqueue(user.id, 'tasks', id, 'upsert', row as unknown as Record<string, unknown>);
    setProposedTaskTitle('');
    setTaskApprovedToast(true);
    setTimeout(() => setTaskApprovedToast(false), 2500);
  };

  const activeModeCfg = MODE_CONFIG.find((m) => m.id === mode)!;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Gemini AI Mentor (BYOK)</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Powered by your personal encrypted Gemini API key. Grounded strictly in your verified tracker data.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/app/settings?tab=ai')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-medium hover:border-[var(--border-strong)]"
        >
          <Settings className="h-3.5 w-3.5" />
          {credStatus?.configured
            ? `Key: ${credStatus.credential?.key_hint} (${credStatus.credential?.selected_model})`
            : 'Configure Gemini Key'}
        </button>
      </div>

      {/* Key Status Notice */}
      {!credLoading && (!credStatus?.configured || credError) && (
        <Card className="border-amber-500/30 bg-amber-500/10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <strong>
                  {credError
                    ? 'AI Edge Function not reachable or server encryption not configured yet.'
                    : 'No Gemini API key configured for your account.'}
                </strong>
                <p className="mt-0.5 text-amber-200/80">
                  {credError instanceof Error
                    ? credError.message
                    : 'Add your personal Google AI Studio Gemini key in Settings -> AI. All other tracker modules work independently.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/app/settings?tab=ai')}
              className="rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white"
            >
              Open AI Settings
            </button>
          </div>
        </Card>
      )}

      {/* Mode Switcher */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {MODE_CONFIG.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMode(m.id)}
            className={`rounded-2xl border p-4 text-left transition ${
              mode === m.id
                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <span className="text-[var(--accent)]">{m.icon}</span>
              {m.label}
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{m.desc}</p>
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-4">
        {/* Context Permissions & Citations */}
        <Card className="space-y-4">
          <div>
            <h2 className="text-sm font-bold">Authorized Data Context</h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Choose which tracker sections the AI can read. Nothing is ever modified automatically.
            </p>
          </div>

          <div className="space-y-2">
            {(Object.keys(contextPerms) as Array<keyof AiAllowedContext>).map((k) => (
              <label key={k} className="flex cursor-pointer items-center justify-between text-xs capitalize">
                <span>{k}</span>
                <input
                  type="checkbox"
                  checked={contextPerms[k]}
                  onChange={(e) => setContextPerms({ ...contextPerms, [k]: e.target.checked })}
                  className="accent-[var(--accent)]"
                />
              </label>
            ))}
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Data Included In Prompt
            </div>
            <div className="flex flex-wrap gap-1.5">
              {dataFacts.map((f) => (
                <Badge key={f} tone="neutral">
                  {f}
                </Badge>
              ))}
            </div>
          </div>

          {mode === 'planner' && (
            <form onSubmit={handleApprovePlannerTask} className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              <div className="text-xs font-semibold">Approve Suggestion to Planner</div>
              <input
                value={proposedTaskTitle}
                onChange={(e) => setProposedTaskTitle(e.target.value)}
                placeholder="Paste suggested task title..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-[var(--ok)] px-3 py-1.5 text-xs font-semibold text-black"
              >
                Approve &amp; Add to Today
              </button>
              {taskApprovedToast && (
                <div className="flex items-center gap-1 text-[11px] text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Added to Today&apos;s Planner
                </div>
              )}
            </form>
          )}
        </Card>

        {/* Chat Area */}
        <Card className="flex h-[540px] flex-col lg:col-span-3" padding="p-0">
          <div className="flex-1 space-y-3 overflow-y-auto p-5">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <Sparkles className="h-8 w-8 text-[var(--accent)]" />
                <h3 className="mt-3 font-display text-lg font-bold">{activeModeCfg.label}</h3>
                <p className="mt-1 max-w-md text-xs text-[var(--text-secondary)]">{activeModeCfg.desc}</p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {activeModeCfg.prompts.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => void sendMessage(p)}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'ml-auto bg-[var(--accent)] text-white'
                      : m.isError
                        ? 'border border-rose-500/30 bg-rose-500/10 text-rose-300'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                  }`}
                >
                  {m.text || (streaming ? 'Thinking...' : '')}
                </div>
              ))
            )}
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="border-t border-[var(--border-subtle)] p-3"
          >
            {imageName && mode === 'doubt' && (
              <div className="mb-2 flex items-center justify-between rounded-lg bg-[var(--bg-subtle)] px-3 py-1 text-xs">
                <span>Attached image: {imageName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setImageBase64(null);
                    setImageName('');
                  }}
                  className="text-[var(--bad)]"
                >
                  Remove
                </button>
              </div>
            )}
            <div className="flex items-center gap-2">
              {mode === 'doubt' && (
                <label
                  title="Attach question image"
                  className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <ImagePlus className="h-4 w-4" />
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) => handleImagePick(e.target.files?.[0])}
                  />
                </label>
              )}

              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`Ask ${activeModeCfg.label}...`}
                className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 py-2.5 text-sm"
              />

              {streaming ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  aria-label="Cancel response"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--bad)] px-4 text-xs font-semibold text-white"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Stop
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-xs font-semibold text-white disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              )}
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
