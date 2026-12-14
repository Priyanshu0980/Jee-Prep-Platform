import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BarChart3,
  BookOpen,
  Calendar,
  CalendarCheck,
  CheckSquare,
  FileBarChart2,
  FileText,
  Flag,
  Layers,
  LayoutDashboard,
  Play,
  Search,
  Settings,
  Sparkles,
  Target,
  Timer,
} from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { useAuth } from '../../hooks/useAuth';
import { db } from '../../lib/offline/db';

interface CommandItem {
  id: string;
  label: string;
  category: string;
  hint?: string;
  icon: React.ReactNode;
  action: () => void;
}

export function CommandPalette() {
  const { commandPaletteOpen, setCommandPaletteOpen, setMynoOpen } = useAppStore();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const chapters = useLiveQuery(
    async () =>
      user
        ? db.syllabus_chapters
            .where('user_id')
            .equals(user.id)
            .and((c) => !c.deleted_at)
            .toArray()
        : [],
    [user?.id],
  );

  const tests = useLiveQuery(
    async () =>
      user
        ? db.tests
            .where('user_id')
            .equals(user.id)
            .and((t) => !t.deleted_at)
            .toArray()
        : [],
    [user?.id],
  );

  const tasks = useLiveQuery(
    async () =>
      user
        ? db.tasks
            .where('user_id')
            .equals(user.id)
            .and((t) => !t.deleted_at && t.status === 'pending')
            .toArray()
        : [],
    [user?.id],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
      } else if (e.key === 'Escape' && commandPaletteOpen) {
        setCommandPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandPaletteOpen, setCommandPaletteOpen]);

  const commands = useMemo<CommandItem[]>(() => {
    const nav = (path: string) => () => {
      setCommandPaletteOpen(false);
      navigate(path);
    };

    const base: CommandItem[] = [
      { id: 'nav-dash', label: 'Go to Overview', category: 'Navigation', icon: <LayoutDashboard className="h-4 w-4" />, action: nav('/app') },
      { id: 'nav-today', label: 'Open Today Execution View', category: 'Navigation', icon: <CalendarCheck className="h-4 w-4" />, action: nav('/app/today') },
      { id: 'nav-focus', label: 'Open Focus Timer', category: 'Navigation', icon: <Timer className="h-4 w-4" />, action: nav('/app/focus') },
      { id: 'nav-syl', label: 'Open Syllabus Tracker', category: 'Navigation', icon: <BookOpen className="h-4 w-4" />, action: nav('/app/syllabus') },
      { id: 'nav-tests', label: 'Open Mock Tests & Analytics', category: 'Navigation', icon: <FileText className="h-4 w-4" />, action: nav('/app/tests') },
      { id: 'nav-prac', label: 'Open Practice Log', category: 'Navigation', icon: <Target className="h-4 w-4" />, action: nav('/app/practice') },
      { id: 'nav-mist', label: 'Open Mistake Notebook', category: 'Navigation', icon: <Flag className="h-4 w-4" />, action: nav('/app/mistakes') },
      { id: 'nav-back', label: 'Open Backlogs Manager', category: 'Navigation', icon: <Layers className="h-4 w-4" />, action: nav('/app/backlogs') },
      { id: 'nav-plan', label: 'Open Study Planner', category: 'Navigation', icon: <Calendar className="h-4 w-4" />, action: nav('/app/planner') },
      { id: 'nav-cal', label: 'Open Calendar & One-Way Sync', category: 'Navigation', icon: <CalendarCheck className="h-4 w-4" />, action: nav('/app/calendar') },
      { id: 'nav-ana', label: 'Open Analytics & Heatmap', category: 'Navigation', icon: <BarChart3 className="h-4 w-4" />, action: nav('/app/analytics') },
      { id: 'nav-rep', label: 'Open Weekly/Monthly/Overall Reports', category: 'Navigation', icon: <FileBarChart2 className="h-4 w-4" />, action: nav('/app/reports') },
      { id: 'nav-myno-ws', label: 'Open Myno AI Dedicated Workspace', category: 'Navigation', icon: <Sparkles className="h-4 w-4" />, action: nav('/app/myno') },
      { id: 'nav-ws', label: 'Open Shared Workspace', category: 'Navigation', icon: <LayoutDashboard className="h-4 w-4" />, action: nav('/app/workspace') },
      {
        id: 'nav-ai',
        label: 'Toggle Floating Myno AI',
        category: 'Navigation',
        icon: <Sparkles className="h-4 w-4" />,
        action: () => {
          setCommandPaletteOpen(false);
          setMynoOpen(true);
        },
      },
      { id: 'nav-prof', label: 'Open Profile', category: 'Navigation', icon: <Settings className="h-4 w-4" />, action: nav('/app/profile') },
      { id: 'nav-set', label: 'Open Settings', category: 'Navigation', icon: <Settings className="h-4 w-4" />, action: nav('/app/settings') },
      {
        id: 'act-add-test',
        label: 'Quick Add: Log a Mock Test',
        category: 'Quick Action',
        icon: <Play className="h-4 w-4" />,
        action: nav('/app/tests?new=1'),
      },
    ];

    const chapterItems: CommandItem[] = (chapters ?? []).slice(0, 60).map((c) => ({
      id: `ch-${c.id}`,
      label: c.name,
      category: `Syllabus · ${c.subject}`,
      hint: c.unit_name,
      icon: <BookOpen className="h-4 w-4" />,
      action: () => {
        setCommandPaletteOpen(false);
        navigate(`/app/syllabus?q=${encodeURIComponent(c.name)}`);
      },
    }));

    const testItems: CommandItem[] = (tests ?? []).slice(0, 20).map((t) => ({
      id: `tst-${t.id}`,
      label: t.name,
      category: `Test · ${t.exam_type}`,
      hint: t.test_date,
      icon: <FileText className="h-4 w-4" />,
      action: () => {
        setCommandPaletteOpen(false);
        navigate(`/app/tests?q=${encodeURIComponent(t.name)}`);
      },
    }));

    const taskItems: CommandItem[] = (tasks ?? []).slice(0, 20).map((t) => ({
      id: `tsk-${t.id}`,
      label: t.title,
      category: 'Pending Task',
      hint: t.due_date || undefined,
      icon: <CheckSquare className="h-4 w-4" />,
      action: nav('/app/planner'),
    }));

    return [...base, ...chapterItems, ...testItems, ...taskItems];
  }, [chapters, navigate, setCommandPaletteOpen, setMynoOpen, tasks, tests]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands.slice(0, 11);
    return commands
      .filter(
        (c) =>
          c.label.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          (c.hint && c.hint.toLowerCase().includes(q)),
      )
      .slice(0, 12);
  }, [commands, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, commandPaletteOpen]);

  if (!commandPaletteOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-20 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setCommandPaletteOpen(false);
      }}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] shadow-2xl">
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--text-muted)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && filtered[selectedIndex]) {
                e.preventDefault();
                filtered[selectedIndex].action();
              }
            }}
            placeholder="Search chapters, tests, tasks, or jump to any module..."
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono-num text-[10px] text-[var(--text-muted)]">
            ESC
          </kbd>
        </div>

        <ul className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-[var(--text-muted)]">
              No matching chapters, tests, or commands.
            </li>
          ) : (
            filtered.map((item, idx) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={item.action}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${
                    idx === selectedIndex
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="text-[var(--accent)]">{item.icon}</span>
                    <span className="truncate font-medium text-[var(--text-primary)]">{item.label}</span>
                  </span>
                  <span className="shrink-0 text-xs text-[var(--text-muted)]">
                    {item.hint ? `${item.category} · ${item.hint}` : item.category}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
