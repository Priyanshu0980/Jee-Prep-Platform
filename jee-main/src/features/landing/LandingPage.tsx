import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useInView } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  FileBarChart2,
  Layers,
  Menu,
  NotebookPen,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { BrandLogo, MynoAiOrbitIcon } from '../../components/ui/BrandLogo';
import { GoogleOfficialMark } from '../auth/AuthPage';
import { StaticDashboardPreview } from './StaticDashboardPreview';

function AnimatedCounter({ target, suffix = '' }: { target: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const [val, setVal] = useState(0);

  useEffect(() => {
    if (!inView) return;
    let raf = 0;
    const start = performance.now();
    const duration = 750;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setVal(Math.round(eased * target));
      if (progress < 1) {
        raf = requestAnimationFrame(step);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [inView, target]);

  return (
    <span ref={ref} className="font-mono-num">
      {val}
      {suffix}
    </span>
  );
}

const BENEFITS = [
  'Know exactly where you stand across Main and Advanced targets.',
  'Identify weak chapters through weighted mastery rather than guesswork.',
  'Understand mock-test performance without mixing incompatible marking schemes.',
  'Stop losing track of Revision 1, 2, 3 and spaced mistake reattempts.',
  'Measure daily study consistency with timestamp-backed focus tracking.',
  'Organize lecture, DPP, and sheet backlogs with transparent priority rules.',
  'Generate structured Weekly, Monthly, and Overall Report Cards.',
  'Receive evidence-based recommendations from myno AI using your own key.',
];

const FAQ_ITEMS = [
  {
    q: 'What is CanonEvent?',
    a: 'CanonEvent is a unified JEE Main 2028 and JEE Advanced 2028 preparation operating system designed to combine syllabus tracking, mock test analytics, study focus timers, mistake notebooks, smart planning, report cards, and myno AI in one place.',
  },
  {
    q: 'Is it built for JEE Main and Advanced?',
    a: 'Yes. Every syllabus chapter supports JEE Main and JEE Advanced filters separately, and the mock test module handles both JEE Main patterns and JEE Advanced Paper 1, Paper 2, and combined analyses.',
  },
  {
    q: 'Is it designed for droppers?',
    a: 'Yes. Droppers are the primary workflow focus—covering full-year backlog triage, multi-cycle revisions, Quizrr and offline coaching mock tracking, and 10+ hour daily focus routines.',
  },
  {
    q: 'How do I track Quizrr tests?',
    a: 'Use the Tests module to log Mathongo Quizrr tests via Quick Entry (headline marks, accuracy, date) or Detailed Analysis (subject marks, correct/incorrect/unattempted counts, and chapter-level performance) plus draft saving.',
  },
  {
    q: 'Can I manually add offline coaching tests?',
    a: 'Yes. Select Offline Coaching or Custom as the test source, configure your exact marking scheme (+4/-1, partial marking, or custom max marks), and record full subject and chapter breakdowns.',
  },
  {
    q: 'How does Myno AI work?',
    a: 'myno AI runs as a contextual floating assistant inside CanonEvent and powers Weekly, Monthly, and Overall Report Cards. It reads only the verified tracker sections you authorize and never invents scores or mutates records silently.',
  },
  {
    q: 'Do I need my own Gemini key?',
    a: 'Yes. Each student connects their own personal Gemini API key in Settings. Your key is sent over HTTPS, encrypted server-side with AES-GCM, and never exposed in browser storage or shared with other users. Core tracking works even without AI configured.',
  },
  {
    q: 'Can the application work offline?',
    a: 'Yes. CanonEvent stores active workspace records locally in IndexedDB and queues offline edits in a deterministic outbox with conflict version tracking, syncing automatically when your connection returns.',
  },
  {
    q: 'Is my data private?',
    a: 'Yes. Every Supabase table enforces strict PostgreSQL Row Level Security scoped to auth.uid(), and local IndexedDB data is cleared cleanly on sign-out when synced so no subsequent user sees your preparation data.',
  },
  {
    q: 'Does Google login give Calendar access?',
    a: 'No. Signing in with Google only requests basic identity profile and email scopes. Google Calendar stays completely disconnected until you explicitly authorize Calendar permissions separately in Settings.',
  },
  {
    q: 'Is the platform free?',
    a: 'CanonEvent is open for self-hosting and individual preparation on your own Supabase/Vercel setup with no platform subscription. If you enable myno AI, your usage bills directly against your own Google Gemini API key.',
  },
];

export function LandingPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      {/* 6.1 Navigation / Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--glass-bg)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link to="/" className="shrink-0">
            <BrandLogo size={32} animated />
            <span className="sr-only"> home</span>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-[var(--text-secondary)] lg:flex" aria-label="Primary">
            <a href="#features" className="transition-colors hover:text-[var(--text-primary)]">
              Features
            </a>
            <a href="#preview" className="transition-colors hover:text-[var(--text-primary)]">
              Product preview
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-[var(--text-primary)]">
              How it works
            </a>
            <a href="#benefits" className="transition-colors hover:text-[var(--text-primary)]">
              Benefits
            </a>
            <a href="#faq" className="transition-colors hover:text-[var(--text-primary)]">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              to="/auth"
              className="hidden items-center gap-2 rounded-xl border border-slate-200/75 bg-white px-4 py-2 text-xs font-semibold text-slate-900 shadow-sm transition hover:bg-slate-100 sm:inline-flex"
            >
              <GoogleOfficialMark size={16} />
              <span>Continue with Google</span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-4 py-4 lg:hidden">
            <nav className="flex flex-col gap-3 text-sm font-medium text-[var(--text-secondary)]" aria-label="Mobile">
              {[
                { href: '#features', label: 'Features' },
                { href: '#preview', label: 'Product preview' },
                { href: '#how-it-works', label: 'How it works' },
                { href: '#benefits', label: 'Benefits' },
                { href: '#faq', label: 'FAQ' },
              ].map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-2 py-1.5 hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  {link.label}
                </a>
              ))}
              <Link
                to="/auth"
                onClick={() => setMobileMenuOpen(false)}
                className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-900"
              >
                <GoogleOfficialMark size={17} />
                Continue with Google
              </Link>
            </nav>
          </div>
        )}
      </header>

      <main>
        {/* SECTION 1: Hero */}
        <section className="ce-hero-grid relative overflow-hidden border-b border-[var(--border-subtle)]">
          <div
            className="pointer-events-none absolute -top-24 left-1/2 h-[480px] w-[860px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(52,120,246,0.20),transparent_68%)]"
            aria-hidden="true"
          />

          <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:py-22">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-cyan)]">
                <span className="h-2 w-2 rounded-full bg-[var(--accent-cyan)]" aria-hidden="true" />
                CanonEvent · JEE Main & Advanced 2028
              </div>

              <h1 className="mt-6 font-display text-4xl font-bold tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08]">
                Your JEE preparation. One clear direction.
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
                Track your syllabus, analyze your mock tests, organize revisions and understand your progress with one
                intelligent JEE preparation workspace.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  to="/auth"
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition-all hover:bg-[var(--accent-electric)] active:scale-[0.99]"
                >
                  Get started
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#preview"
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] px-6 py-3.5 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-card-hover)]"
                >
                  Explore CanonEvent
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[var(--text-muted)]">
                <span>Offline-first IndexedDB sync</span>
                <span>Google-only sign-in</span>
                <span>BYOK Gemini via myno AI</span>
              </div>
            </motion.div>

            {/* Hero Composition: Orbit + Layered Glass Snapshot */}
            <motion.div
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.08, ease: 'easeOut' }}
              className="relative"
            >
              <div className="ce-glass relative rounded-3xl p-5 sm:p-6 shadow-2xl">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
                  <div className="flex items-center gap-2.5">
                    <MynoAiOrbitIcon size={24} />
                    <div>
                      <p className="font-display text-sm font-bold text-[var(--text-primary)]">Preparation Orbit</p>
                      <p className="text-[11px] text-[var(--text-muted)]">Sample JEE 2028 telemetry</p>
                    </div>
                  </div>
                  <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-2.5 py-1 font-mono-num text-[11px] text-[var(--accent-cyan)]">
                    Make every effort count.
                  </span>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-primary)]/70 p-4">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                      Physics · Electrostatics
                    </span>
                    <div className="mt-2 flex items-baseline justify-between">
                      <span className="font-mono-num text-xl font-bold text-[var(--accent-cyan)]">82%</span>
                      <span className="text-[11px] text-emerald-400">PYQs Complete</span>
                    </div>
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div className="h-full w-[82%] rounded-full bg-[#3478F6]" />
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-primary)]/70 p-4">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                      Quizrr QFT Series
                    </span>
                    <div className="mt-2 flex items-baseline justify-between">
                      <span className="font-mono-num text-xl font-bold text-[var(--text-primary)]">218 / 300</span>
                      <span className="text-[11px] text-[var(--accent-fg)]">87.4% Acc</span>
                    </div>
                    <div className="mt-2.5 flex items-end gap-1.5 h-6">
                      {[46, 54, 59, 64, 68, 73].map((h, i) => (
                        <div
                          key={i}
                          className="flex-1 rounded-sm bg-[#3478F6]/70"
                          style={{ height: `${h}%` }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Focus Player Preview Strip */}
                <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-4 py-3">
                  <div>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">Focus Session · Rotational Motion</p>
                    <p className="text-[11px] text-[var(--text-muted)]">Stopwatch · Timestamp-persisted</p>
                  </div>
                  <div className="font-mono-num text-sm font-bold text-[var(--accent-cyan)]">01:24:18</div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* SECTION 2: Feature Showcase (Editorial Alternating Layouts) */}
        <section id="features" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-fg)]">
              Purpose-Built System
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Every core workflow engineered together
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              Built specifically for JEE Main and Advanced preparation—without generic school clutter, fake streaks, or
              scattered spreadsheets.
            </p>
          </div>

          <div className="mt-14 space-y-12">
            {/* Editorial Band 1: Syllabus & Weighted Mastery */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.35 }}
              className="grid items-center gap-8 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 sm:p-8 lg:grid-cols-2"
            >
              <div>
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-cyan)]">
                  <BookOpen className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-display text-2xl font-bold">Intelligent Syllabus Tracking</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  Track theory, lectures, notes, DPPs, Main & Advanced PYQs, Revision 1–3, and chapter tests across Physics,
                  Chemistry, and Mathematics—with transparent weighted mastery formulas.
                </p>
                <ul className="mt-4 space-y-2 text-xs text-[var(--text-secondary)]">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[var(--accent-cyan)]" /> Separate JEE Main & JEE Advanced filters
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[var(--accent-cyan)]" /> Editable chapter catalog & custom topics
                  </li>
                </ul>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 text-xs">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
                  <span className="font-semibold text-[var(--text-primary)]">Rotational Motion · Physics</span>
                  <span className="font-mono-num font-bold text-amber-300">71% Mastery</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {['Theory ✓', 'Lectures ✓', 'DPP ✓', 'PYQs ✓', 'Rev 1 ✓', 'Rev 2 Due'].map((pill) => (
                    <span
                      key={pill}
                      className={`rounded-lg border px-2.5 py-1 ${
                        pill.includes('Due')
                          ? 'border-amber-400/35 bg-amber-400/10 text-amber-300'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {pill}
                    </span>
                  ))}
                </div>
              </div>
            </motion.div>

            {/* Editorial Band 2: Mock Test Analytics + Practice */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.35 }}
              className="grid items-center gap-8 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 sm:p-8 lg:grid-cols-2"
            >
              <div className="order-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 text-xs lg:order-1">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-[var(--bg-card)] p-3">
                    <p className="text-[10px] text-[var(--text-muted)]">Paper 1</p>
                    <p className="mt-1 font-mono-num text-base font-bold text-[var(--text-primary)]">112 / 180</p>
                  </div>
                  <div className="rounded-xl bg-[var(--bg-card)] p-3">
                    <p className="text-[10px] text-[var(--text-muted)]">Paper 2</p>
                    <p className="mt-1 font-mono-num text-base font-bold text-[var(--accent-cyan)]">104 / 180</p>
                  </div>
                  <div className="rounded-xl bg-[var(--bg-card)] p-3">
                    <p className="text-[10px] text-[var(--text-muted)]">Combined</p>
                    <p className="mt-1 font-mono-num text-base font-bold text-emerald-400">216 / 360</p>
                  </div>
                </div>
              </div>
              <div className="order-1 lg:order-2">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-cyan)]">
                  <BarChart3 className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-display text-2xl font-bold">Mock Test Analytics & Practice Logs</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  Built around manual Mathongo Quizrr and offline coaching mock entry—supporting Quick Entry, Detailed
                  Analysis, drafts, JEE Main, and separate JEE Advanced Paper 1 + Paper 2 comparisons.
                </p>
              </div>
            </motion.div>

            {/* Compact Multi-Module Capabilities Row */}
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  icon: Clock,
                  title: 'Persistent Focus Player',
                  desc: 'Spotify-inspired bottom focus bar using wall-clock timestamps across routes, tab sleep, and reloads.',
                },
                {
                  icon: Calendar,
                  title: 'Smart Planner & Calendar',
                  desc: 'Daily/weekly time blocks, recurring drills, backlog triage, and optional explicit Google Calendar sync.',
                },
                {
                  icon: NotebookPen,
                  title: 'Mistake Notebook & Revisions',
                  desc: 'Categorize conceptual, formula, and calculation mistakes with spaced reattempt review scheduling.',
                },
                {
                  icon: Sparkles,
                  title: 'myno AI Contextual Assistant',
                  desc: 'Floating contextual assistant across all modules with your own AES-GCM encrypted Gemini API key.',
                },
                {
                  icon: FileBarChart2,
                  title: 'Weekly, Monthly & Overall Reports',
                  desc: 'Deterministic preparation metrics paired with structured myno AI commentary saved over time.',
                },
                {
                  icon: WifiOff,
                  title: 'Offline-First Synchronization',
                  desc: 'Record sessions, practice sets, and tests offline in IndexedDB with idempotent outbox conflict recovery.',
                },
              ].map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 transition-colors hover:border-[var(--border-strong)]"
                  >
                    <Icon className="h-5 w-5 text-[var(--accent-cyan)]" />
                    <h3 className="mt-4 font-display text-lg font-bold text-[var(--text-primary)]">{feat.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{feat.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 3: Animated Statistics */}
        <section className="border-y border-[var(--border-subtle)] bg-[var(--bg-secondary)] py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { value: 3, suffix: '', label: 'Core JEE Subjects', detail: 'Physics, Chemistry & Mathematics' },
                { value: 2, suffix: '', label: 'Exam Targets', detail: 'JEE Main & JEE Advanced 2028' },
                { value: 11, suffix: '', label: 'Integrated Modules', detail: 'Syllabus, Tests, Reports & more' },
                { value: 1, suffix: '', label: 'Unified Workspace', detail: 'Make every effort count.' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6"
                >
                  <div className="text-4xl font-bold text-[var(--accent-cyan)]">
                    <AnimatedCounter target={stat.value} suffix={stat.suffix} />
                  </div>
                  <div className="mt-2 font-display text-base font-bold text-[var(--text-primary)]">{stat.label}</div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{stat.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 4: Non-Interactive Dashboard Preview */}
        <section id="preview" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-fg)]">
                Product Preview
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                Designed for high-clarity daily execution
              </h2>
            </div>
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Static non-interactive preview using sample illustrative records
            </p>
          </div>

          <StaticDashboardPreview />
        </section>

        {/* SECTION 5: How It Works */}
        <section id="how-it-works" className="border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-fg)]">How It Works</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                From sign-in to structured daily clarity
              </h2>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  step: '01',
                  title: 'Connect with Google',
                  desc: 'Sign in using your Google account to create an isolated CanonEvent workspace synced across cloud and IndexedDB.',
                },
                {
                  step: '02',
                  title: 'Set up your JEE 2028 path',
                  desc: 'Configure JEE Main & Advanced 2028 targets, dropper study hours, Asia/Kolkata timezone, and custom chapter structure.',
                },
                {
                  step: '03',
                  title: 'Track study, practice & mocks',
                  desc: 'Run the persistent focus timer, log daily DPP/PYQ counts, capture mistakes, and enter Quizrr or coaching tests.',
                },
                {
                  step: '04',
                  title: 'Review with myno AI & Reports',
                  desc: 'Generate Weekly, Monthly, and Overall Report Cards and ask myno AI for grounded revision and planning guidance.',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6"
                >
                  <span className="font-mono-num text-xs font-bold text-[var(--accent-cyan)]">STEP {item.step}</span>
                  <h3 className="mt-3 font-display text-lg font-bold text-[var(--text-primary)]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 6: Benefits */}
        <section id="benefits" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-fg)]">Practical Value</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                Built to answer the questions every serious dropper asks
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                No fabricated rank predictions or vanity metrics—just honest data organization so every study hour
                compounds.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {BENEFITS.map((benefit) => (
                <div
                  key={benefit}
                  className="flex items-start gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 text-sm text-[var(--text-secondary)]"
                >
                  <Layers className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-cyan)]" />
                  <span>{benefit}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 7: FAQ */}
        <section id="faq" className="border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <h2 className="font-display text-3xl font-bold tracking-tight">Frequently asked questions</h2>
            <div className="mt-8 space-y-3">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[var(--text-primary)]"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-[var(--border-subtle)] px-5 py-3.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 8: Final Call to Action */}
        <section className="mx-auto max-w-5xl px-4 py-20 sm:px-6">
          <div className="ce-surface-card relative overflow-hidden rounded-3xl p-8 text-center sm:p-14">
            <div
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(52,120,246,0.16),transparent_65%)]"
              aria-hidden="true"
            />
            <div className="relative z-10">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-cyan)]">
                CanonEvent · JEE 2028
              </p>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                Make your preparation count.
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm text-[var(--text-secondary)]">
                Your syllabus mastery, mock test breakdown, daily focus sessions, and myno AI report cards—unified in
                one private workspace.
              </p>
              <div className="mt-7 flex justify-center">
                <Link
                  to="/auth"
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 hover:bg-[var(--accent-electric)]"
                >
                  Create your CanonEvent workspace
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* SECTION 9: Footer */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)] py-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <BrandLogo size={26} compact />
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              Make every effort count. Built for JEE Main & Advanced 2028 preparation.
            </p>
          </div>
          <div className="flex flex-wrap gap-6 text-xs text-[var(--text-secondary)]">
            <a href="#features" className="hover:text-[var(--text-primary)]">
              Features
            </a>
            <a href="#preview" className="hover:text-[var(--text-primary)]">
              Product preview
            </a>
            <a href="#how-it-works" className="hover:text-[var(--text-primary)]">
              How it works
            </a>
            <a href="#faq" className="hover:text-[var(--text-primary)]">
              FAQ
            </a>
            <Link to="/auth" className="hover:text-[var(--text-primary)]">
              Continue with Google
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
