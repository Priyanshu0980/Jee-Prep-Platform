import { useState } from 'react';
import { BarChart3, BookOpen, CheckCircle2, Flame, LayoutDashboard, Sparkles } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

type PreviewTab = 'dashboard' | 'syllabus' | 'tests' | 'ai' | 'heatmap';

const DEMO_TEST_TREND = [
  { name: 'QPT-01', mainPct: 54, phy: 58, chem: 62, math: 42 },
  { name: 'QPT-02', mainPct: 61, phy: 66, chem: 64, math: 53 },
  { name: 'QPT-03', mainPct: 65, phy: 72, chem: 69, math: 54 },
  { name: 'QFT-01', mainPct: 71, phy: 75, chem: 74, math: 64 },
  { name: 'QFT-02', mainPct: 76, phy: 81, chem: 77, math: 70 },
];

const DEMO_CHAPTERS = [
  { name: 'Rotational Motion', subject: 'Physics', mastery: 78, status: 'Revision Due', tag: 'Main + Adv' },
  { name: 'Electrostatics', subject: 'Physics', mastery: 91, status: 'Completed', tag: 'Main + Adv' },
  { name: 'Chemical & Ionic Equilibrium', subject: 'Chemistry', mastery: 64, status: 'Practice In Progress', tag: 'Main + Adv' },
  { name: 'General Organic Chemistry', subject: 'Chemistry', mastery: 88, status: 'Completed', tag: 'Main + Adv' },
  { name: 'Definite Integration', subject: 'Mathematics', mastery: 56, status: 'Needs Improvement', tag: 'Main + Adv' },
];

export function InteractiveDemoPreview() {
  const [tab, setTab] = useState<PreviewTab>('dashboard');
  const [selectedDay, setSelectedDay] = useState<number>(82);

  const tabs: Array<{ id: PreviewTab; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-3.5 w-3.5" /> },
    { id: 'syllabus', label: 'Syllabus', icon: <BookOpen className="h-3.5 w-3.5" /> },
    { id: 'tests', label: 'Mock Analytics', icon: <BarChart3 className="h-3.5 w-3.5" /> },
    { id: 'ai', label: 'AI Mentor', icon: <Sparkles className="h-3.5 w-3.5" /> },
    { id: 'heatmap', label: 'Consistency', icon: <Flame className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="overflow-hidden rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-2xl">
      {/* Window Chrome + Clear Demo Badge */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-rose-500/70" />
          <span className="h-3 w-3 rounded-full bg-amber-500/70" />
          <span className="h-3 w-3 rounded-full bg-emerald-500/70" />
          <span className="ml-2 text-xs font-medium text-[var(--text-secondary)]">
            Interactive Workspace Preview
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                tab === t.id
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-400">
          Sample Demo Data
        </span>
      </div>

      {/* Preview Body */}
      <div className="p-5 sm:p-6">
        {tab === 'dashboard' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Studied Today</div>
                <div className="mt-1 font-mono-num text-2xl font-bold text-[var(--accent-fg)]">6h 45m</div>
                <div className="mt-1 text-xs text-[var(--text-secondary)]">68% of 10h daily goal</div>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Syllabus Mastery</div>
                <div className="mt-1 font-mono-num text-2xl font-bold text-emerald-400">64%</div>
                <div className="mt-1 text-xs text-[var(--text-secondary)]">41 / 64 chapters solid</div>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Latest Mains</div>
                <div className="mt-1 font-mono-num text-2xl font-bold text-[var(--text-primary)]">228 / 300</div>
                <div className="mt-1 text-xs text-emerald-400">84.2% accuracy · +15 vs prev</div>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Revision Due</div>
                <div className="mt-1 font-mono-num text-2xl font-bold text-amber-400">5 items</div>
                <div className="mt-1 text-xs text-[var(--text-secondary)]">3 mistakes + 2 chapters</div>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 lg:col-span-2">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Subject Syllabus Progress
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">NTA-JEE-2025-v1</span>
                </div>
                <div className="space-y-3">
                  {[
                    { name: 'Physics', pct: 68, color: 'var(--phys)' },
                    { name: 'Chemistry', pct: 71, color: 'var(--chem)' },
                    { name: 'Mathematics', pct: 54, color: 'var(--math)' },
                  ].map((s) => (
                    <div key={s.name}>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="font-medium text-[var(--text-primary)]">{s.name}</span>
                        <span className="font-mono-num text-[var(--text-secondary)]">{s.pct}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        <div className="h-full rounded-full" style={{ width: `${s.pct}%`, backgroundColor: s.color }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Today&apos;s Focus Queue
                </div>
                <ul className="space-y-2 text-xs">
                  <li className="flex items-center gap-2 text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="line-through opacity-75">Electrostatics 35 PYQs (Adv)</span>
                  </li>
                  <li className="flex items-center gap-2 text-[var(--text-primary)]">
                    <span className="h-2 w-2 rounded-full bg-amber-400" />
                    <span>Definite Integration · 45m drill</span>
                  </li>
                  <li className="flex items-center gap-2 text-[var(--text-primary)]">
                    <span className="h-2 w-2 rounded-full bg-blue-400" />
                    <span>Analyse QFT-02 calculation slips</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        )}

        {tab === 'syllabus' && (
          <div className="space-y-2.5">
            {DEMO_CHAPTERS.map((ch) => (
              <div
                key={ch.name}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">{ch.name}</span>
                    <span className="rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
                      {ch.tag}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    {ch.subject} · {ch.status}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-28 h-2 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent)]"
                      style={{ width: `${ch.mastery}%` }}
                    />
                  </div>
                  <span className="w-10 text-right font-mono-num text-xs font-bold text-[var(--text-primary)]">
                    {ch.mastery}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'tests' && (
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="h-56 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 lg:col-span-2">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                JEE Main Score % Trend (Sample Quizrr Series)
              </div>
              <ResponsiveContainer width="100%" height="88%">
                <AreaChart data={DEMO_TEST_TREND}>
                  <defs>
                    <linearGradient id="demoGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                  <YAxis domain={[30, 100]} stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f1624',
                      borderColor: 'rgba(148,163,184,0.2)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Area type="monotone" dataKey="mainPct" stroke="#3B82F6" strokeWidth={2.5} fill="url(#demoGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                JEE Adv Combined Split
              </div>
              <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
                <div className="text-xs text-[var(--text-secondary)]">Paper 1 · 180 Max</div>
                <div className="font-mono-num text-lg font-bold text-[var(--text-primary)]">98 / 180</div>
              </div>
              <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
                <div className="text-xs text-[var(--text-secondary)]">Paper 2 · 180 Max</div>
                <div className="font-mono-num text-lg font-bold text-[var(--text-primary)]">92 / 180</div>
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Combined: <strong className="font-mono-num text-cyan-400">190 / 360 (52.8%)</strong>
              </div>
            </div>
          </div>
        )}

        {tab === 'ai' && (
          <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-cyan)]">
                <Sparkles className="h-4 w-4" />
                Gemini BYOK · Test Analyst Mode (Sample)
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">Based on: Tests + Mistakes + Practice</span>
            </div>
            <p className="text-sm leading-relaxed text-[var(--text-primary)]">
              <strong>Recorded Fact:</strong> In QFT-02 you scored 228/300 (Physics 81, Chemistry 77, Maths 70) with 6
              incorrect questions in Definite Integration &amp; Ionic Equilibrium.
            </p>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              <strong>Actionable Recommendation:</strong> Dedicate your next 90-minute focus block to Definite Integration
              King-property PYQs and re-attempt the 4 flagged calculation mistakes before starting QFT-03.
            </p>
          </div>
        )}

        {tab === 'heatmap' && (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                91-Day Consistency Activity (Click any tile)
              </span>
              <span className="font-mono-num text-xs text-cyan-400">
                Day #{selectedDay}: {(4 + (selectedDay % 6) * 0.9).toFixed(1)}h studied · {(selectedDay % 4) * 15 + 20} Qs
              </span>
            </div>
            <div className="grid grid-cols-13 gap-1.5 sm:grid-cols-26">
              {Array.from({ length: 91 }).map((_, idx) => {
                const level = (idx * 7 + 3) % 5;
                const colors = [
                  'bg-[var(--bg-subtle)]',
                  'bg-blue-900/50',
                  'bg-blue-700/70',
                  'bg-blue-500/85',
                  'bg-cyan-400',
                ];
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedDay(idx + 1)}
                    aria-label={`Demo day ${idx + 1}`}
                    className={`aspect-square rounded-[4px] transition ${colors[level]} ${
                      selectedDay === idx + 1 ? 'ring-2 ring-white' : ''
                    }`}
                  />
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
