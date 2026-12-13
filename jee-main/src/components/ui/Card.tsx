import type { ReactNode } from 'react';

export function Card({
  children,
  className = '',
  padding = 'p-5',
}: {
  children: ReactNode;
  className?: string;
  padding?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] ${padding} transition-colors ${className}`}
    >
      {children}
    </section>
  );
}

export function StatCard({
  label,
  value,
  subtext,
  icon,
  tone = 'default',
  onClick,
}: {
  label: string;
  value: ReactNode;
  subtext?: ReactNode;
  icon?: ReactNode;
  tone?: 'default' | 'accent' | 'ok' | 'warn' | 'bad';
  onClick?: () => void;
}) {
  const toneClass =
    tone === 'accent'
      ? 'text-[var(--accent-fg)]'
      : tone === 'ok'
        ? 'text-[var(--ok)]'
        : tone === 'warn'
          ? 'text-[var(--warn)]'
          : tone === 'bad'
            ? 'text-[var(--bad)]'
            : 'text-[var(--text-primary)]';

  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`w-full text-left rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 transition ${
        onClick ? 'hover:border-[var(--border-strong)] hover:bg-[var(--bg-card-hover)]' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.11em] text-[var(--text-secondary)]">
          {label}
        </span>
        {icon && <span className="text-[var(--text-muted)]">{icon}</span>}
      </div>
      <div className={`mt-2 font-mono-num text-2xl font-bold ${toneClass}`}>{value}</div>
      {subtext && <div className="mt-1 text-xs text-[var(--text-secondary)]">{subtext}</div>}
    </Comp>
  );
}

export function ProgressBar({
  value,
  color = 'var(--accent)',
  height = 'h-2',
  label,
}: {
  value: number;
  color?: string;
  height?: string;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      className={`w-full overflow-hidden rounded-full bg-[var(--bg-subtle)] ${height}`}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div
        className="h-full rounded-full transition-[width] duration-300"
        style={{ width: `${clamped}%`, backgroundColor: color }}
      />
    </div>
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'accent' | 'ok' | 'warn' | 'bad';
}) {
  const styles = {
    neutral: 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
    accent: 'border-blue-500/30 bg-blue-500/15 text-blue-400',
    ok: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400',
    warn: 'border-amber-500/30 bg-amber-500/15 text-amber-400',
    bad: 'border-rose-500/30 bg-rose-500/15 text-rose-400',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-6 py-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--accent)]">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[var(--text-secondary)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <div className="animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
      <div className="h-3 w-28 rounded bg-[var(--bg-subtle)]" />
      <div className="mt-3 h-7 w-20 rounded bg-[var(--bg-subtle)]" />
      {Array.from({ length: lines }).map((_, idx) => (
        <div key={idx} className="mt-3 h-3 w-full rounded bg-[var(--bg-subtle)]" />
      ))}
    </div>
  );
}
