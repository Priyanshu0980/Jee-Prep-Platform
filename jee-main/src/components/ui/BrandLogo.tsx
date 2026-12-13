import { motion } from 'framer-motion';

interface BrandLogoProps {
  size?: number;
  showWordmark?: boolean;
  compact?: boolean;
  variant?: 'dark' | 'light';
  animated?: boolean;
}

export function OrbitSymbol({
  size = 32,
  variant = 'dark',
  animated = false,
}: {
  size?: number;
  variant?: 'dark' | 'light';
  animated?: boolean;
}) {
  const bg = variant === 'light' ? '#EEF4FF' : '#0A1020';
  const strokeMain = variant === 'light' ? '#2563EB' : '#3478F6';
  const strokeCyan = variant === 'light' ? '#0284C7' : '#70D8FF';
  const centerNode = variant === 'light' ? '#0F172A' : '#F5F7FB';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="64" height="64" rx="16" fill={bg} />
      <rect
        x="1.5"
        y="1.5"
        width="61"
        height="61"
        rx="14.5"
        stroke={strokeMain}
        strokeOpacity="0.35"
        strokeWidth="1.5"
      />
      {/* Subtle orbital ring */}
      <ellipse
        cx="32"
        cy="32"
        rx="23"
        ry="10.5"
        transform="rotate(-28 32 32)"
        stroke={strokeCyan}
        strokeOpacity="0.45"
        strokeWidth="2"
      />
      {/* Primary CanonEvent 'C' orbital arc */}
      <path
        d="M44.5 20.8C41.3 17.6 36.9 15.8 32 15.8C22.9 15.8 15.5 23.1 15.5 32.2C15.5 41.3 22.9 48.6 32 48.6C37.2 48.6 41.8 46.5 44.9 43"
        stroke={strokeMain}
        strokeWidth="5"
        strokeLinecap="round"
      />
      {/* Focal center node */}
      <circle cx="32" cy="32.2" r="3.4" fill={centerNode} fillOpacity="0.92" />
      {/* Orbiting milestone node */}
      {animated ? (
        <motion.circle
          cx="49.5"
          cy="22"
          r="4.2"
          fill={strokeCyan}
          animate={{ scale: [1, 1.15, 1], opacity: [0.9, 1, 0.9] }}
          transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
        />
      ) : (
        <circle cx="49.5" cy="22" r="4.2" fill={strokeCyan} />
      )}
    </svg>
  );
}

export function MynoAiOrbitIcon({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="18" cy="18" r="15.5" stroke="#528DFF" strokeOpacity="0.45" strokeWidth="1.5" />
      <ellipse
        cx="18"
        cy="18"
        rx="13.5"
        ry="5.8"
        transform="rotate(-24 18 18)"
        stroke="#70D8FF"
        strokeWidth="1.8"
      />
      <ellipse
        cx="18"
        cy="18"
        rx="13.5"
        ry="5.8"
        transform="rotate(34 18 18)"
        stroke="#3478F6"
        strokeWidth="1.8"
      />
      <circle cx="18" cy="18" r="3" fill="#F5F7FB" />
      <circle cx="28.5" cy="12.5" r="2.3" fill="#70D8FF" />
    </svg>
  );
}

export function BrandLogo({
  size = 32,
  showWordmark = true,
  compact = false,
  variant = 'dark',
  animated = false,
}: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <OrbitSymbol size={size} variant={variant} animated={animated} />
      {showWordmark && (
        <span
          className={`font-display font-bold tracking-tight whitespace-nowrap ${
            variant === 'light' ? 'text-slate-900' : 'text-[var(--text-primary)]'
          }`}
        >
          Canon<span className={variant === 'light' ? 'text-blue-600' : 'text-[var(--accent-cyan)]'}>Event</span>
          {!compact && (
            <span className="ml-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-[var(--accent-fg)]">
              2028
            </span>
          )}
        </span>
      )}
    </span>
  );
}
