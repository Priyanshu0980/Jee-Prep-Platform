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
  Lock,
  Menu,
  NotebookPen,
  Sparkles,
  Users,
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
    const duration = 700;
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
  'Track Main and Advanced mastery separately without duplicating shared theory chapters.',
  'Organize Chemistry across Physical, Organic, and Inorganic dashboards automatically.',
  'Log Quizrr mocks & Marks App practice without mixing CanonEvent with an exam engine.',
  'Detect recurring mistakes cleanly — marked resolved only after recorded correction attempts.',
  'Use natural-language commands with Myno AI (e.g. logging study hours or practice counts).',
  'Receive privacy-filtered Groq analytical insight cards paired with PDF intelligence reports.',
  'Push scheduled tasks, tests, and revision blocks one-way to Google Calendar.',
  'Collaborate in optional invite-only Shared Workspaces while keeping personal data private.',
];

const FAQ_ITEMS = [
  {
    q: 'What is CanonEvent?',
    a: 'CanonEvent is a JEE Main & JEE Advanced preparation tracker, analytics platform, and management command centre. You continue practicing on Marks App or taking mocks on Quizrr/coaching platforms, and track everything cleanly inside CanonEvent.',
  },
  {
    q: 'Who can sign up right now?',
    a: 'CanonEvent launches in private, invite-only beta for an initial cohort. The Owner is provisioned cleanly first, and additional members join via invitation grants.',
  },
  {
    q: 'Is CanonEvent a question bank or online test platform?',
    a: 'No. CanonEvent never replaces Marks App or Quizrr — instead it provides direct shortcuts to both and helps you import, organize, and diagnose your real preparation history.',
  },
  {
    q: 'How do Myno AI and Groq work together?',
    a: 'Myno AI uses your personal server-encrypted Gemini API key as an auditable assistant (floating bar + dedicated workspace) with undoable actions and memory. Groq powers a separate Insights Engine interpreting only privacy-filtered quantitative metrics.',
  },
  {
    q: 'Do I need my own Gemini API key?',
    a: 'Yes for Myno AI. Each student saves their own Gemini API key over HTTPS; it is encrypted server-side and never exposed to frontend storage or other users.',
  },
  {
    q: 'Does Google Sign-In grant Google Calendar access?',
    a: 'No. Google Sign-In only requests basic profile identity (name, email, picture). Google Calendar is an optional separate one-way sync (CanonEvent -> Google Calendar) connected manually in Settings.',
  },
  {
    q: 'How are Shared Workspaces kept private?',
    a: 'Every user owns a private personal workspace isolated by PostgreSQL Row Level Security. Only explicitly shared workspace tasks, goals, files, and discussions appear inside a Shared Workspace.',
  },
  {
    q: 'Does CanonEvent guarantee a JEE rank or percentile?',
    a: 'No. CanonEvent only displays recorded scores, actual percentiles you supply, or clearly labelled analytical estimates when data supports them — never fabricated predictions.',
  },
];

export function LandingPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      {/* Header */}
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
              Harsh Demo Preview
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

        {mobileMenuOpen && (
          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-4 py-4 lg:hidden">
            <nav className="flex flex-col gap-3 text-sm font-medium text-[var(--text-secondary)]" aria-label="Mobile">
              {[
                { href: '#features', label: 'Features' },
                { href: '#preview', label: 'Harsh Demo Preview' },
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
        {/* 1. HERO */}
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
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                CanonEvent · Invite-Only JEE Preparation OS
              </div>

              <h1 className="mt-6 font-display text-4xl font-bold tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08]">
                Track. Analyse. Improve.
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
                Your JEE Main &amp; Advanced preparation command centre. Organize Physics, Physical/Organic/Inorganic
                Chemistry &amp; Maths, import Quizrr mocks, log Marks App practice, and plan with Myno AI.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  to="/auth"
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition-all hover:bg-[var(--accent-electric)]"
                >
                  Continue with Google
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#preview"
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] px-6 py-3.5 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-card-hover)]"
                >
                  Explore Harsh&apos;s Demo Preview
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[var(--text-muted)]">
                <span>PKCE Google OAuth</span>
                <span>Myno AI (Personal Gemini Key)</span>
                <span>Groq Analytical Insights</span>
              </div>
            </motion.div>

            {/* Hero Showcase Panel (Harsh Demo) */}
            <motion.div
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.08, ease: 'easeOut' }}
              className="relative"
            >
              <div className="ce-glass relative rounded-3xl p-5 shadow-2xl sm:p-6">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
                  <div className="flex items-center gap-2.5">
                    <MynoAiOrbitIcon size={24} />
                    <div>
                      <p className="font-display text-sm font-bold text-[var(--text-primary)]">
                        Sample Interaction · Harsh
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">Illustrative Myno AI action flow</p>
                    </div>
                  </div>
                  <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-2.5 py-1 font-mono-num text-[11px] text-[var(--accent-cyan)]">
                    Demo Persona
                  </span>
                </div>

                <div className="mt-4 space-y-3 text-xs">
                  <div className="rounded-2xl bg-[var(--accent)] px-4 py-2.5 text-white">
                    Harsh: &ldquo;I solved 60 Physics questions from Electrostatics today: 42 correct, 12 incorrect and 6 skipped.&rdquo;
                  </div>
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-primary)]/80 p-3.5 text-[var(--text-secondary)]">
                    <p className="font-semibold text-[var(--accent-cyan)]">Myno AI · Executed &amp; Audited (Undoable)</p>
                    <p className="mt-1 leading-relaxed">
                      Logged Physics &gt; Electrostatics practice (77.8% acc), updated Main practice indicator, and scheduled
                      a 25-minute mistake review before your next Quizrr mock.
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-4 py-3">
                  <div>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">Focus Session · Physical Chemistry</p>
                    <p className="text-[11px] text-[var(--text-muted)]">Breaks excluded from study totals</p>
                  </div>
                  <div className="font-mono-num text-sm font-bold text-[var(--accent-cyan)]">01:24:18</div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 2. FEATURE SHOWCASE */}
        <section id="features" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-fg)]">
              Complete Preparation Ecosystem
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Every core JEE workflow unified with strict data integrity
            </h2>
          </div>

          <div className="mt-14 space-y-12">
            {/* Band 1 */}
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
                <h3 className="mt-4 font-display text-2xl font-bold">
                  5-Component Syllabus &amp; Physical / Organic / Inorganic Split
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  Shared chapter catalog with independent Main &amp; Advanced tracking across Theory, Practice, PYQs,
                  Revision, and Test Performance—plus full progress audit history.
                </p>
                <ul className="mt-4 space-y-2 text-xs text-[var(--text-secondary)]">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[var(--accent-cyan)]" /> Never marks chapters mastered from lectures alone
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[var(--accent-cyan)]" /> Distinguishes unknown progress from zero progress
                  </li>
                </ul>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 text-xs">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
                  <span className="font-semibold text-[var(--text-primary)]">Chemical Thermodynamics · Physical</span>
                  <span className="font-mono-num font-bold text-amber-300">Main 76% · Adv 61%</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {['Theory 100%', 'Practice 80%', 'PYQs 65%', 'Revision 50%', 'Test Perf: Unknown'].map((pill) => (
                    <span
                      key={pill}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-[var(--text-secondary)]"
                    >
                      {pill}
                    </span>
                  ))}
                </div>
              </div>
            </motion.div>

            {/* Band 2 */}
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
                    <p className="text-[10px] text-[var(--text-muted)]">Harsh Demo P1</p>
                    <p className="mt-1 font-mono-num text-base font-bold text-[var(--text-primary)]">112 / 180</p>
                  </div>
                  <div className="rounded-xl bg-[var(--bg-card)] p-3">
                    <p className="text-[10px] text-[var(--text-muted)]">Harsh Demo P2</p>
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
                <h3 className="mt-4 font-display text-2xl font-bold">
                  Quizrr &amp; Marks App Integration + Report Importer
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  One-click shortcuts to Quizrr and Marks App, plus Myno-assisted import of screenshots, PDFs, CSV, or
                  Excel sheets with duplicate detection and editable preview before saving.
                </p>
              </div>
            </motion.div>

            {/* Module Capabilities Grid */}
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  icon: Clock,
                  title: 'Timestamp Focus Player & Breaks',
                  desc: 'Spotify-inspired bottom player with Pomodoro/custom/stopwatch modes, inactivity prompt, muted default sounds, and separate break tracking.',
                },
                {
                  icon: Calendar,
                  title: 'Planner & One-Way Google Calendar',
                  desc: 'Day/Week/Month schedules, adaptive missed-task proposals, and clean CanonEvent -> Google Calendar synchronization.',
                },
                {
                  icon: NotebookPen,
                  title: 'Mistake Intelligence & Adaptive Revision',
                  desc: 'Mistakes resolve only after successful recorded correction attempts; Myno flags repeat error patterns automatically.',
                },
                {
                  icon: Sparkles,
                  title: 'Myno AI Action Layer & Memory',
                  desc: 'Floating assistant + dedicated Myno workspace using your encrypted Gemini key with action audit history & Undo.',
                },
                {
                  icon: FileBarChart2,
                  title: 'Groq Insights & Editorial PDF Reports',
                  desc: 'Deterministic Weekly, Monthly, and Overall reports with Editorial & Compact Analytical PDF export formats.',
                },
                {
                  icon: Users,
                  title: 'Optional Shared Workspaces',
                  desc: 'Invite study partners with Owner/Admin/Member roles, MFA protection, shared tasks/goals/files, and strict private isolation.',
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

        {/* 3. ANIMATED SCOPE METRICS */}
        <section className="border-y border-[var(--border-subtle)] bg-[var(--bg-secondary)] py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { value: 5, suffix: '', label: 'Chapter Mastery Pillars', detail: 'Theory, Practice, PYQs, Revision & Tests' },
                { value: 3, suffix: '', label: 'Chemistry Divisions', detail: 'Physical, Organic & Inorganic tracked' },
                { value: 2, suffix: '', label: 'PDF Report Formats', detail: 'Premium Editorial & Compact Analytical' },
                { value: 1, suffix: '', label: 'Command Centre', detail: 'Track. Analyse. Improve.' },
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

        {/* 4. HARSH DEMO DASHBOARD PREVIEW */}
        <section id="preview" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-fg)]">
                Product Preview · Harsh
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                Built around Harsh&apos;s authentic JEE 2028 workflow
              </h2>
            </div>
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Isolated illustrative demo data — real accounts always display your own Google profile &amp; records
            </p>
          </div>

          <StaticDashboardPreview />
        </section>

        {/* 5. HOW IT WORKS */}
        <section id="how-it-works" className="border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">How CanonEvent works</h2>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  step: '01',
                  title: 'Join via Google & Invite',
                  desc: 'Authenticate securely via PKCE Google OAuth. New members claim an invite grant while the Owner configures access.',
                },
                {
                  step: '02',
                  title: '2-Minute Personalization',
                  desc: 'Set preparation type, target year, study target, strongest/weakest subjects, and Myno mentoring style.',
                },
                {
                  step: '03',
                  title: 'Track Study, Marks & Quizrr',
                  desc: 'Log focus sessions, practice sets from Marks App, mock results from Quizrr, mistakes, and backlogs.',
                },
                {
                  step: '04',
                  title: 'Analyse & Improve',
                  desc: 'Review Groq insight cards, adaptive spaced revisions, Myno recommendations, and PDF intelligence reports.',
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

        {/* 6. BENEFITS */}
        <section id="benefits" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-fg)]">Practical Value</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                Clarity over clutter
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                CanonEvent answers three questions every day: Where am I in my preparation? What should I do today? How
                am I progressing?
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

        {/* 7. FAQ */}
        <section id="faq" className="border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <h2 className="font-display text-3xl font-bold tracking-tight">Frequently asked questions</h2>
            <div className="mt-8 space-y-3">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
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

        {/* 8. FINAL CTA */}
        <section className="mx-auto max-w-5xl px-4 py-20 sm:px-6">
          <div className="ce-surface-card relative overflow-hidden rounded-3xl p-8 text-center sm:p-14">
            <div
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(52,120,246,0.16),transparent_65%)]"
              aria-hidden="true"
            />
            <div className="relative z-10">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-cyan)]">
                CanonEvent · Track. Analyse. Improve.
              </p>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                Ready to organize every study hour?
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm text-[var(--text-secondary)]">
                Sign in with an invited Google account or provision your Owner workspace.
              </p>
              <div className="mt-7 flex justify-center">
                <Link
                  to="/auth"
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 hover:bg-[var(--accent-electric)]"
                >
                  Sign in with Google
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer with Privacy & Terms links */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)] py-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <BrandLogo size={26} compact />
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              Track. Analyse. Improve. Invite-only JEE Main &amp; Advanced preparation workspace.
            </p>
          </div>
          <div className="flex flex-wrap gap-6 text-xs text-[var(--text-secondary)]">
            <a href="#features" className="hover:text-[var(--text-primary)]">
              Features
            </a>
            <a href="#preview" className="hover:text-[var(--text-primary)]">
              Harsh Demo
            </a>
            <a href="#faq" className="hover:text-[var(--text-primary)]">
              FAQ
            </a>
            <Link to="/privacy" className="hover:text-[var(--text-primary)]">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-[var(--text-primary)]">
              Terms of Service
            </Link>
            <Link to="/auth" className="hover:text-[var(--text-primary)]">
              Continue with Google
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
