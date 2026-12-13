interface BrandLogoProps {
  size?: number;
  showWordmark?: boolean;
  compact?: boolean;
}

export function BrandLogo({ size = 32, showWordmark = true, compact = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="64" height="64" rx="16" fill="#0F1624" />
        <rect x="2" y="2" width="60" height="60" rx="14" stroke="#3B82F6" strokeOpacity="0.4" strokeWidth="2" />
        <path
          d="M18 44L31.5 16L46 44"
          stroke="#3B82F6"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M23.5 34.5H40.5" stroke="#22D3EE" strokeWidth="4" strokeLinecap="round" />
        <circle cx="46.5" cy="18.5" r="4" fill="#22D3EE" />
      </svg>
      {showWordmark && (
        <span className="font-display font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
          Apex<span className="text-[var(--accent-fg)]">JEE</span>
          {!compact && (
            <span className="ml-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono-num text-[11px] font-semibold text-[var(--accent-cyan)]">
              2028
            </span>
          )}
        </span>
      )}
    </span>
  );
}
