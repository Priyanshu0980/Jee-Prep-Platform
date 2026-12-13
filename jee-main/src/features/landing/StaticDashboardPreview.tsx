import { BrandLogo, MynoAiOrbitIcon } from '../../components/ui/BrandLogo';

const WEEKLY_HOURS = [
  { day: 'Mon', hours: 8.2 },
  { day: 'Tue', hours: 9.4 },
  { day: 'Wed', hours: 7.6 },
  { day: 'Thu', hours: 10.1 },
  { day: 'Fri', hours: 8.8 },
  { day: 'Sat', hours: 11.0 },
  { day: 'Sun', hours: 8.4 },
];

const HEATMAP_CELLS = [
  1, 2, 3, 2, 4, 3, 2,
  2, 3, 4, 4, 3, 2, 1,
  3, 4, 2, 3, 4, 4, 3,
  2, 3, 3, 4, 3, 4, 3,
];

export function StaticDashboardPreview() {
  return (
    <div
      role="region"
      aria-label="Illustrative product preview of CanonEvent dashboard"
      className="pointer-events-none select-none overflow-hidden rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-secondary)] shadow-[0_30px_90px_-30px_rgba(37,99,235,0.28)]"
    >
      {/* Top Browser / App Frame Chrome */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-5 py-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-600/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-600/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-600/80" />
          </div>
          <span className="font-mono-num text-[11px] text-[var(--text-muted)]">canonevent.app/app</span>
        </div>
        <span className="rounded-full border border-[var(--accent-fg)]/35 bg-[var(--accent-soft)] px-3 py-0.5 text-[11px] font-semibold text-[var(--accent-cyan)]">
          Illustrative product preview · Sample data
        </span>
      </div>

      {/* App Shell Grid */}
      <div className="grid lg:grid-cols-[210px_1fr]">
        {/* Static Sidebar */}
        <aside className="hidden border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-4 lg:flex lg:flex-col lg:justify-between">
          <div>
            <BrandLogo size={24} compact />
            <div className="mt-5 space-y-1 text-xs">
              {[
                { name: 'Overview', active: true },
                { name: 'Today', active: false },
                { name: 'Syllabus', active: false },
                { name: 'Tests', active: false },
                { name: 'Practice', active: false },
                { name: 'Planner', active: false },
                { name: 'Backlogs', active: false },
                { name: 'Mistakes', active: false },
                { name: 'Analytics', active: false },
                { name: 'Reports', active: false },
              ].map((item) => (
                <div
                  key={item.name}
                  className={`rounded-lg px-3 py-1.5 font-medium ${
                    item.active
                      ? 'border border-[var(--accent-electric)]/30 bg-[var(--accent-soft)] text-[var(--accent-cyan)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {item.name}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 text-[11px]">
            <div className="font-semibold text-[var(--text-primary)]">JEE 2028 Target</div>
            <div className="mt-0.5 text-[var(--text-muted)]">Dropper · Main + Adv</div>
          </div>
        </aside>

        {/* Main Workspace Canvas */}
        <div className="p-4 sm:p-6">
          {/* Top Status Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-fg)]">
                Overview · Sample Workspace
              </p>
              <h3 className="mt-1 font-display text-lg font-bold text-[var(--text-primary)] sm:text-xl">
                Consistent execution across Main & Advanced
              </h3>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs text-[var(--text-secondary)]">
              <MynoAiOrbitIcon size={18} />
              <span>myno AI · Context Ready</span>
            </div>
          </div>

          {/* Primary KPI Strip */}
          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Daily Study Time</p>
              <p className="mt-1.5 font-mono-num text-2xl font-bold text-[var(--accent-cyan)]">8h 25m</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">84% of 10h daily goal</p>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Syllabus Mastery</p>
              <p className="mt-1.5 font-mono-num text-2xl font-bold text-[var(--text-primary)]">64.2%</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">Weighted theory + PYQ + Rev</p>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Recent Mock Score</p>
              <p className="mt-1.5 font-mono-num text-2xl font-bold text-emerald-400">218 / 300</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">Quizrr QFT-12 · 87% accuracy</p>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Revisions & Backlogs</p>
              <p className="mt-1.5 font-mono-num text-2xl font-bold text-amber-300">5 due</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">3 spaced mistakes · 2 chapters</p>
            </div>
          </div>

          {/* Analytics Middle Grid */}
          <div className="mt-4 grid gap-4 xl:grid-cols-3">
            {/* Subject Progress Bars */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
              <p className="text-xs font-semibold text-[var(--text-primary)]">Subject Mastery Breakdown</p>
              <div className="mt-4 space-y-3.5 text-xs">
                {[
                  { subject: 'Physics', pct: 68, color: '#3478F6', detail: 'Electrostatics & Mechanics strong' },
                  { subject: 'Chemistry', pct: 65, color: '#34D399', detail: 'Ionic Equilibrium revision due' },
                  { subject: 'Mathematics', pct: 59, color: '#70D8FF', detail: 'Definite Integration PYQs active' },
                ].map((row) => (
                  <div key={row.subject}>
                    <div className="flex justify-between font-medium">
                      <span className="text-[var(--text-primary)]">{row.subject}</span>
                      <span className="font-mono-num text-[var(--text-secondary)]">{row.pct}%</span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div className="h-full rounded-full" style={{ width: `${row.pct}%`, backgroundColor: row.color }} />
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">{row.detail}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Weekly Activity Bars */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[var(--text-primary)]">Weekly Study Activity</p>
                <span className="font-mono-num text-[11px] text-[var(--accent-cyan)]">63.5h total</span>
              </div>
              <div className="mt-5 flex h-32 items-end justify-between gap-2">
                {WEEKLY_HOURS.map((bar) => (
                  <div key={bar.day} className="flex flex-1 flex-col items-center gap-1.5">
                    <div className="flex h-24 w-full items-end rounded-md bg-[var(--bg-subtle)] p-0.5">
                      <div
                        className="w-full rounded bg-gradient-to-t from-[#2563EB] to-[#70D8FF]"
                        style={{ height: `${Math.round((bar.hours / 12) * 100)}%` }}
                      />
                    </div>
                    <span className="font-mono-num text-[10px] text-[var(--text-muted)]">{bar.day}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Consistency Heatmap + Performance Insight */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[var(--text-primary)]">28-Day Consistency</p>
                <span className="text-[11px] text-[var(--text-muted)]">Study + Practice + Rev</span>
              </div>
              <div className="mt-3 grid grid-cols-7 gap-1.5">
                {HEATMAP_CELLS.map((lvl, idx) => (
                  <div
                    key={idx}
                    className="h-4 rounded-[4px]"
                    style={{
                      backgroundColor:
                        lvl === 4
                          ? '#3478F6'
                          : lvl === 3
                            ? 'rgba(52,120,246,0.62)'
                            : lvl === 2
                              ? 'rgba(52,120,246,0.34)'
                              : 'rgba(148,168,198,0.12)',
                    }}
                  />
                ))}
              </div>
              <div className="mt-4 rounded-xl border border-[var(--accent-electric)]/25 bg-[var(--accent-soft)] p-3 text-[11px]">
                <p className="font-semibold text-[var(--accent-cyan)]">myno AI Weekly Insight</p>
                <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">
                  Recorded 14 formula/calculation errors in Rotational Motion across 2 tests. Schedule a 45m timed PYQ
                  reattempt block before Saturday&apos;s mock.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
