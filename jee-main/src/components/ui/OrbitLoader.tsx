import { OrbitSymbol } from './BrandLogo';

export function OrbitLoader({
  label = 'Loading CanonEvent...',
  size = 44,
}: {
  label?: string;
  size?: number;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-8" role="status" aria-live="polite">
      <div className="relative flex items-center justify-center">
        <div
          className="absolute inset-[-6px] rounded-2xl border border-[var(--accent-fg)]/30 animate-spin"
          style={{ animationDuration: '4s' }}
          aria-hidden="true"
        />
        <OrbitSymbol size={size} animated />
      </div>
      <p className="text-xs font-medium tracking-wide text-[var(--text-secondary)]">{label}</p>
    </div>
  );
}

export function SkeletonCard({ rows = 3 }: { rows?: number }) {
  return (
    <div
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 animate-pulse"
      aria-hidden="true"
    >
      <div className="h-3.5 w-32 rounded bg-[var(--bg-subtle)]" />
      <div className="mt-3 h-7 w-24 rounded bg-[var(--bg-subtle)]" />
      <div className="mt-4 space-y-2">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-3 rounded bg-[var(--bg-subtle)]" style={{ width: `${88 - i * 12}%` }} />
        ))}
      </div>
    </div>
  );
}
