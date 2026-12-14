import { motion } from 'framer-motion';
import { RefreshCw } from 'lucide-react';
import { OrbitSymbol } from './BrandLogo';

interface CanonLoadingScreenProps {
  statusMessage?: string;
  error?: string | null;
  onRetry?: () => void;
}

export function CanonLoadingScreen({
  statusMessage = 'Initializing CanonEvent',
  error = null,
  onRetry,
}: CanonLoadingScreenProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#080C14] px-6 text-[#F5F7FB]"
      role="status"
      aria-live="polite"
    >
      {/* Subtle Blue Orbital Lighting */}
      <div
        className="pointer-events-none absolute h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(52,120,246,0.18),transparent_68%)]"
        aria-hidden="true"
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3 }}
        className="relative flex flex-col items-center text-center"
      >
        <div className="relative flex items-center justify-center">
          <div
            className="absolute inset-[-12px] rounded-3xl border border-[#3478F6]/35 animate-spin"
            style={{ animationDuration: '4.5s' }}
            aria-hidden="true"
          />
          <div
            className="absolute inset-[-22px] rounded-[28px] border border-[#70D8FF]/15 animate-spin"
            style={{ animationDuration: '9s', animationDirection: 'reverse' }}
            aria-hidden="true"
          />
          <OrbitSymbol size={64} animated />
        </div>

        <h1 className="mt-7 font-display text-2xl font-bold tracking-tight">
          Canon<span className="text-[#70D8FF]">Event</span>
        </h1>
        <p className="mt-1 font-mono-num text-xs font-semibold uppercase tracking-[0.2em] text-[#669DFF]">
          Track. Analyse. Improve.
        </p>

        {!error ? (
          <div className="mt-7 flex flex-col items-center gap-3">
            <div className="h-1 w-48 overflow-hidden rounded-full bg-white/10">
              <motion.div
                className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#2563EB] to-[#70D8FF]"
                animate={{ x: ['-100%', '200%'] }}
                transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
              />
            </div>
            <p className="text-xs font-medium text-[#A0AFC3]">{statusMessage}</p>
          </div>
        ) : (
          <div className="mt-7 max-w-sm rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200">
            <p className="font-semibold text-rose-100">Connection check paused</p>
            <p className="mt-1 leading-relaxed">{error}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3478F6]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Connection
              </button>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
}
