import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CheckCircle2,
  ImagePlus,
  Minimize2,
  Plus,
  Send,
  Settings,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { MynoAiOrbitIcon } from '../../components/ui/BrandLogo';
import { useAuth } from '../../hooks/useAuth';
import { useAppStore } from '../../stores/useAppStore';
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
import type { AiAllowedContext, AiMessage, AiMode, StudyTask } from '../../types/domain';
import { useQuery } from '@tanstack/react-query';

const INTERACTIVE_MODES: Array<{ id: AiMode; label: string; prompts: string[] }> = [
  {
    id: 'mentor',
    label: 'JEE Mentor',
    prompts: ['Diagnose my weakest preparation bottlenecks right now', 'What should I focus on next?'],
  },
  {
    id: 'test_analyst',
    label: 'Test Analyst',
    prompts: ['Analyze my latest mock accuracy and negative marks', 'Compare Physics vs Chemistry vs Maths trend'],
  },
  {
    id: 'planner',
    label: 'Study Planner',
    prompts: ['Suggest a focused 6-hour study block plan for today', 'Break my top backlog into 45m blocks'],
  },
  {
    id: 'doubt',
    label: 'Doubt Assistant',
    prompts: ['Explain angular momentum conservation step by step', 'Clarify SN1 vs SN2 stereochemistry'],
  },
];

export function MynoAiWidget() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const {
    mynoOpen,
    mynoMode,
    mynoContext,
    pendingMynoPrompt,
    setMynoOpen,
    setMynoMode,
    clearPendingMynoPrompt,
  } = useAppStore();

  const tz = profile?.timezone || 'Asia/Kolkata';
  const todayKey = toLocalDateKey(new Date(), tz);

  const [messages, setMessages] = useState<Array<{ id: string; role: 'user' | 'model'; text: string; isError?: boolean }>>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imageName, setImageName] = useState('');
  const [showContextToggles, setShowContextToggles] = useState(false);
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
  const [taskSavedNotice, setTaskSavedNotice] = useState(false);
  const [activeConvId] = useState(() => crypto.randomUUID());

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const { data: credStatus } = useQuery({
    queryKey: ['ai-credentials', user?.id],
    queryFn: fetchAiCredentialStatus,
    enabled: Boolean(user && mynoOpen),
    retry: false,
  });

  const sessions = useLiveQuery(
    async () => (user && mynoOpen ? db.study_sessions.where('user_id').equals(user.id).and((s) => !s.deleted_at).toArray() : []),
    [user?.id, mynoOpen],
  );
  const chapters = useLiveQuery(
    async () => (user && mynoOpen ? db.syllabus_chapters.where('user_id').equals(user.id).and((c) => !c.deleted_at).toArray() : []),
    [user?.id, mynoOpen],
  );
  const progressRows = useLiveQuery(
    async () => (user && mynoOpen ? db.chapter_progress.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray() : []),
    [user?.id, mynoOpen],
  );
  const tests = useLiveQuery(
    async () => (user && mynoOpen ? db.tests.where('user_id').equals(user.id).and((t) => !t.deleted_at).toArray() : []),
    [user?.id, mynoOpen],
  );
  const papers = useLiveQuery(
    async () => (user && mynoOpen ? db.test_papers.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray() : []),
    [user?.id, mynoOpen],
  );
  const practiceLogs = useLiveQuery(
    async () => (user && mynoOpen ? db.practice_logs.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray() : []),
    [user?.id, mynoOpen],
  );
  const mistakes = useLiveQuery(
    async () => (user && mynoOpen ? db.mistakes.where('user_id').equals(user.id).and((m) => !m.deleted_at).toArray() : []),
    [user?.id, mynoOpen],
  );
  const backlogs = useLiveQuery(
    async () => (user && mynoOpen ? db.backlog_items.where('user_id').equals(user.id).and((b) => !b.deleted_at).toArray() : []),
    [user?.id, mynoOpen],
  );
  const tasks = useLiveQuery(
    async () => (user && mynoOpen ? db.tasks.where('user_id').equals(user.id).and((t) => !t.deleted_at).toArray() : []),
    [user?.id, mynoOpen],
  );

  // Scroll to bottom when messages change
  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, mynoOpen]);

  const { contextSummary, allowedSections } = useMemo(() => {
    const lines: string[] = [];
    const sections: string[] = [];

    lines.push(
      `Student: ${profile?.display_name || 'Aspirant'} | Target: JEE ${profile?.target_year || 2028} (${
        profile?.prep_type || 'Dropper'
      }) | Today: ${todayKey} | Active Screen: ${mynoContext.pageLabel} (${mynoContext.route})`,
    );
    if (mynoContext.selectedSubject) lines.push(`Focused Subject: ${mynoContext.selectedSubject}`);
    if (mynoContext.selectedChapter) lines.push(`Focused Chapter: ${mynoContext.selectedChapter}`);
    if (mynoContext.selectedTestName) lines.push(`Focused Test: ${mynoContext.selectedTestName}`);
    if (mynoContext.detailHint) lines.push(`Screen Detail: ${mynoContext.detailHint}`);

    if (contextPerms.study) {
      sections.push('study');
      const byDay = aggregateStudyHoursByDay(sessions ?? [], tz);
      const todayHrs = ((byDay[todayKey]?.totalSeconds ?? 0) / 3600).toFixed(1);
      let weekSec = 0;
      for (let i = 0; i < 7; i++) {
        const k = toLocalDateKey(new Date(Date.now() - i * 86400_000), tz);
        weekSec += byDay[k]?.totalSeconds ?? 0;
      }
      lines.push(`STUDY: Today ${todayHrs}h (Goal ${profile?.daily_study_goal_hours ?? 10}h), 7d ${(weekSec / 3600).toFixed(1)}h.`);
    }

    if (contextPerms.syllabus) {
      sections.push('syllabus');
      const progMap = new Map((progressRows ?? []).map((p) => [p.chapter_id, p]));
      const bySub = (['Physics', 'Chemistry', 'Mathematics'] as const).map((sub) => {
        const chs = (chapters ?? []).filter((c) => c.subject === sub);
        const avg = chs.length
          ? Math.round(
              chs.reduce((a, c) => a + (progMap.get(c.id) ? computeChapterMastery(progMap.get(c.id)!).score : 0), 0) /
                chs.length,
            )
          : 0;
        return `${sub}: ${avg}%`;
      });
      lines.push(`SYLLABUS: ${bySub.join(' | ')}`);
    }

    if (contextPerms.tests) {
      sections.push('tests');
      const scored = (tests ?? [])
        .filter((t) => !t.is_draft && t.marks_obtained !== null)
        .sort((a, b) => (a.test_date < b.test_date ? 1 : -1))
        .slice(0, 4);
      if (scored.length) {
        lines.push(
          `TESTS: ${scored
            .map((t) => {
              const an = computeTestAnalytics(t, papers ?? []);
              return `${t.name} (${t.exam_type}): ${an.totalMarksObtained}/${an.totalMaxMarks} (${an.percentage}%)`;
            })
            .join(' ; ')}`,
        );
      }
    }

    if (contextPerms.practice) {
      sections.push('practice');
      const acc = computePracticeAccuracy(practiceLogs ?? []);
      lines.push(`PRACTICE: ${acc.attempted} Qs, ${acc.accuracyPct}% acc.`);
    }

    if (contextPerms.mistakes) {
      sections.push('mistakes');
      const openM = (mistakes ?? []).filter((m) => m.status !== 'reattempted_ok');
      lines.push(`MISTAKES: ${openM.length} open.`);
    }

    if (contextPerms.backlog) {
      sections.push('backlog');
      const openB = (backlogs ?? []).filter((b) => b.status !== 'completed');
      lines.push(`BACKLOG: ${openB.length} open.`);
    }

    if (contextPerms.planner) {
      sections.push('planner');
      const pendingT = (tasks ?? []).filter((t) => t.status === 'pending');
      lines.push(`PLANNER: ${pendingT.length} pending tasks.`);
    }

    return { contextSummary: lines.join('\n'), allowedSections: sections };
  }, [backlogs, chapters, contextPerms, mistakes, mynoContext, papers, practiceLogs, profile, progressRows, sessions, tasks, tests, todayKey, tz]);

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const [, base64] = result.split(',');
      if (base64) {
        setImageBase64(base64);
        setImageMimeType(file.type || 'image/png');
        setImageName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSend = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? input).trim();
    if (!text || streaming) return;

    if (!navigator.onLine) {
      setMessages((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: 'user', text },
        {
          id: crypto.randomUUID(),
          role: 'model',
          text: 'You are currently offline. Live myno AI requests require internet connectivity; your tracker data remains saved locally.',
          isError: true,
        },
      ]);
      if (!overridePrompt) setInput('');
      return;
    }

    const userMsg = { id: crypto.randomUUID(), role: 'user' as const, text };
    const assistantMsgId = crypto.randomUUID();
    const historyForApi = [...messages.filter((m) => !m.isError), userMsg]
      .slice(-12)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg, { id: assistantMsgId, role: 'model', text: '' }]);
    if (!overridePrompt) setInput('');
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const fullText = await streamAiChat({
        mode: mynoMode,
        messages: historyForApi,
        contextSummary,
        allowedSections,
        imageBase64: mynoMode === 'doubt' ? imageBase64 : null,
        imageMimeType,
        signal: controller.signal,
        onChunk: (acc) => {
          setMessages((prev) => prev.map((m) => (m.id === assistantMsgId ? { ...m, text: acc } : m)));
        },
      });

      if (user) {
        const now = new Date().toISOString();
        const userEntry: AiMessage = {
          id: userMsg.id,
          user_id: user.id,
          conversation_id: activeConvId,
          role: 'user',
          mode: mynoMode,
          content: text,
          model: null,
          created_at: now,
        };
        const aiEntry: AiMessage = {
          id: assistantMsgId,
          user_id: user.id,
          conversation_id: activeConvId,
          role: 'model',
          mode: mynoMode,
          content: fullText,
          model: credStatus?.credential?.selected_model || null,
          created_at: now,
        };
        await db.ai_messages.bulkPut([userEntry, aiEntry]).catch(() => {});
      }

      setImageBase64(null);
      setImageMimeType(null);
      setImageName('');
    } catch (err) {
      const aborted = err instanceof DOMException && err.name === 'AbortError';
      const errText = aborted
        ? 'Request cancelled.'
        : err instanceof Error
          ? err.message
          : 'myno AI request failed.';
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantMsgId ? { ...m, text: errText, isError: !aborted } : m)),
      );
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  useEffect(() => {
    if (mynoOpen && pendingMynoPrompt && !streaming) {
      const p = pendingMynoPrompt;
      clearPendingMynoPrompt();
      void handleSend(p);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mynoOpen, pendingMynoPrompt]);

  const handleApproveProposedTask = async () => {
    if (!user || !proposedTaskTitle.trim()) return;
    const task: StudyTask = {
      id: crypto.randomUUID(),
      user_id: user.id,
      title: proposedTaskTitle.trim(),
      subject: mynoContext.selectedSubject || 'General',
      chapter_name: mynoContext.selectedChapter || '',
      priority: 'H',
      status: 'pending',
      due_date: todayKey,
      scheduled_start: null,
      estimated_minutes: 45,
      actual_minutes: null,
      is_recurring: false,
      recurrence_rule: null,
      last_completed_date: null,
      notes: 'Added after reviewing myno AI recommendation.',
      sort_order: Date.now(),
      source: 'myno-ai-approved',
      version: 1,
      updated_at: new Date().toISOString(),
      deleted_at: null,
    };
    await mutateLocalAndEnqueue(user.id, 'tasks', task.id, 'upsert', task as unknown as Record<string, unknown>);
    setProposedTaskTitle('');
    setTaskSavedNotice(true);
    setTimeout(() => setTaskSavedNotice(false), 2500);
  };

  const activeModeCfg = INTERACTIVE_MODES.find((m) => m.id === mynoMode) ?? INTERACTIVE_MODES[0];

  return (
    <>
      {/* Floating Launcher Pill */}
      {!mynoOpen && (
        <motion.button
          type="button"
          onClick={() => setMynoOpen(true)}
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          aria-label="Open myno AI assistant"
          className="ce-glass fixed bottom-36 right-4 z-40 inline-flex items-center gap-2.5 rounded-full px-4 py-2.5 shadow-[0_12px_36px_-10px_rgba(52,120,246,0.55)] transition md:bottom-24 md:right-6"
        >
          <MynoAiOrbitIcon size={22} />
          <span className="font-display text-sm font-bold text-[var(--text-primary)]">myno AI</span>
          <span className="hidden rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-cyan)] sm:inline">
            {mynoContext.pageLabel}
          </span>
        </motion.button>
      )}

      {/* Contextual Popup (Desktop bottom-right, Mobile full-height sheet) */}
      <AnimatePresence>
        {mynoOpen && (
          <motion.section
            role="dialog"
            aria-label="myno AI Assistant"
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.2 }}
            className="ce-glass fixed inset-0 z-50 flex flex-col bg-[var(--bg-secondary)] shadow-2xl md:inset-auto md:bottom-20 md:right-6 md:h-[min(640px,80vh)] md:w-[430px] md:rounded-3xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <MynoAiOrbitIcon size={24} />
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">myno AI</h2>
                    <span className="rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-cyan)]">
                      {mynoContext.pageLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {credStatus?.configured
                      ? `${credStatus.credential?.selected_model || 'Gemini'} · BYOK Ready`
                      : 'Add your Gemini key in Settings -> AI'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowContextToggles((v) => !v)}
                  title="Data permissions"
                  aria-label="Toggle AI data context permissions"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Settings className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  title="Clear thread"
                  aria-label="Clear conversation"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMynoOpen(false)}
                  aria-label="Minimize myno AI"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Minimize2 className="hidden h-4 w-4 md:block" />
                  <X className="h-4 w-4 md:hidden" />
                </button>
              </div>
            </div>

            {/* Mode Switcher */}
            <div className="flex gap-1.5 overflow-x-auto border-b border-[var(--border-subtle)] px-3 py-2">
              {INTERACTIVE_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMynoMode(m.id)}
                  className={`shrink-0 rounded-xl px-2.5 py-1 text-xs font-medium transition ${
                    mynoMode === m.id
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Context Permissions Drawer */}
            {showContextToggles && (
              <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3 text-xs">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">Authorized Data Scope</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMynoOpen(false);
                      navigate('/app/settings?tab=ai');
                    }}
                    className="text-[var(--accent-fg)] hover:underline"
                  >
                    Manage Key
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(contextPerms) as Array<keyof AiAllowedContext>).map((k) => (
                    <label key={k} className="inline-flex items-center gap-1.5 capitalize text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={contextPerms[k]}
                        onChange={(e) => setContextPerms((p) => ({ ...p, [k]: e.target.checked }))}
                      />
                      {k}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Chat Thread */}
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {!credStatus?.configured && (
                <div className="flex items-start justify-between gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>Connect your personal Gemini API key in Settings to stream responses.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMynoOpen(false);
                      navigate('/app/settings?tab=ai');
                    }}
                    className="shrink-0 rounded-lg bg-amber-400/20 px-2 py-1 font-semibold text-amber-100"
                  >
                    Configure
                  </button>
                </div>
              )}

              {messages.length === 0 ? (
                <div className="space-y-3 py-4">
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    Context-aware on <strong>{mynoContext.pageLabel}</strong>. Every response separates verified metrics
                    from recommendations and never modifies schedules without your approval.
                  </p>
                  <div className="space-y-2">
                    {activeModeCfg.prompts.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => void handleSend(p)}
                        className="block w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-left text-xs text-[var(--text-primary)] hover:border-[var(--accent-electric)]"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMynoOpen(false);
                        navigate('/app/reports');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-cyan)] hover:underline"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      Open Weekly, Monthly & Overall Report Cards
                    </button>
                  </div>
                </div>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-[var(--accent)] text-white'
                          : m.isError
                            ? 'border border-rose-500/35 bg-rose-500/10 text-rose-200'
                            : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                      }`}
                    >
                      {m.text || (streaming ? 'Thinking...' : '')}
                    </div>
                  </div>
                ))
              )}

              {mynoMode === 'planner' && messages.length > 0 && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent-cyan)]">
                    <Calendar className="h-3.5 w-3.5" />
                    Approve Suggested Task
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    <input
                      value={proposedTaskTitle}
                      onChange={(e) => setProposedTaskTitle(e.target.value)}
                      placeholder="Confirm task title to add to Today..."
                      className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleApproveProposedTask()}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-white"
                    >
                      <Plus className="h-3 w-3" />
                      Approve
                    </button>
                  </div>
                  {taskSavedNotice && (
                    <p className="mt-1.5 flex items-center gap-1 text-[11px] text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" /> Added to Today&apos;s plan.
                    </p>
                  )}
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>

            {/* Composer */}
            <div className="border-t border-[var(--border-subtle)] p-3">
              {mynoMode === 'doubt' && imageName && (
                <div className="mb-2 flex items-center justify-between rounded-lg bg-[var(--bg-card)] px-2.5 py-1 text-[11px]">
                  <span className="truncate text-[var(--text-secondary)]">Attached: {imageName}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setImageBase64(null);
                      setImageMimeType(null);
                      setImageName('');
                    }}
                    className="text-rose-400"
                  >
                    Remove
                  </button>
                </div>
              )}

              <div className="flex items-end gap-2">
                {mynoMode === 'doubt' && (
                  <label
                    title="Attach question image"
                    className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <ImagePlus className="h-4 w-4" />
                    <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleImagePick} className="hidden" />
                  </label>
                )}

                <textarea
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder={`Ask myno AI (${activeModeCfg.label})...`}
                  className="max-h-28 min-h-[38px] flex-1 resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs"
                />

                {streaming ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    aria-label="Stop response"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500 text-white"
                  >
                    <Square className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSend()}
                    disabled={!input.trim()}
                    aria-label="Send message"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-white disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
