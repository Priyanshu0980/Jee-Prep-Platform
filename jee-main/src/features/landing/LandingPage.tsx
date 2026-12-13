import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  CloudOff,
  Flag,
  Lock,
  Sparkles,
  Target,
  Timer,
} from 'lucide-react';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { InteractiveDemoPreview } from './InteractiveDemoPreview';

const FEATURES = [
  {
    icon: BookOpen,
    title: 'JEE Main & Advanced Syllabus',
    desc: 'Track theory, lectures, DPPs, PYQs, 3 revision passes, and chapter tests with a transparent mastery score.',
  },
  {
    icon: BarChart3,
    title: 'Manual Mock Test Analytics',
    desc: 'Built for Quizrr, coaching tests, and custom papers. Separate Paper 1 + Paper 2 analytics for JEE Advanced.',
  },
  {
    icon: Timer,
    title: 'Persistent Focus Player',
    desc: 'Spotify-inspired bottom focus bar keeps running across routes, reloads, tab sleep, and offline sessions.',
  },
  {
    icon: Flag,
    title: 'Spaced Mistake Notebook',
    desc: 'Categorize conceptual, calculation, and reading errors with reattempt scheduling and flashcards.',
  },
  {
    icon: Sparkles,
    title: 'Personal Gemini BYOK Mentor',
    desc: 'Bring your own Gemini API key encrypted server-side. Get Mentor, Test Analyst, Planner, and Doubt modes.',
  },
  {
    icon: CloudOff,
    title: 'Offline-First Synchronization',
    desc: 'Log study blocks, practice, and mock scores without internet; IndexedDB outbox syncs cleanly on reconnect.',
  },
];

const FAQS = [
  {
    q: 'How is my data stored and isolated from other students?',
    a: 'Every user gets an isolated account backed by Supabase PostgreSQL Row Level Security (RLS) and user-partitioned local IndexedDB storage. No other account can view or modify your records.',
  },
  {
    q: 'Why does the AI Mentor use my own Gemini API key (BYOK)?',
    a: 'Each student adds their own free or paid Gemini API key in Settings. It is encrypted with AES-GCM inside protected Supabase Edge Functions, never exposed to other users or returned in plaintext.',
  },
  {
    q: 'Does it work with Mathongo Quizrr and offline coaching tests?',
    a: 'Yes. Manual entry supports Quizrr, Offline Coaching, Other Test Series, and Custom tests for both JEE Main and JEE Advanced (Paper 1, Paper 2, and Combined) without fabricating ranks or percentiles.',
  },
  {
    q: 'What happens if my internet disconnects while studying?',
    a: 'All study timer sessions, chapter updates, practice logs, tasks, and test entries save immediately to IndexedDB and queue in an idempotent outbox that synchronizes automatically once online.',
  },
];

export function LandingPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-base)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <BrandLogo size={32} />
          <nav aria-label="Primary" className="hidden items-center gap-7 text-sm font-medium text-[var(--text-secondary)] md:flex">
            <a href="#features" className="hover:text-[var(--text-primary)]">Features</a>
            <a href="#preview" className="hover:text-[var(--text-primary)]">Preview</a>
            <a href="#how-it-works" className="hover:text-[var(--text-primary)]">How it works</a>
            <a href="#faq" className="hover:text-[var(--text-primary)]">FAQ</a>
            <a href="#about" className="hover:text-[var(--text-primary)]">About</a>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link
              to="/auth"
              className="rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
            >
              Sign in
            </Link>
            <Link
              to="/auth?mode=signup"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--accent-hover)]"
            >
              Get started
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main>
      <section className="mx-auto max-w-7xl px-4 pb-16 pt-14 sm:px-6 sm:pt-20">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="mx-auto max-w-3xl text-center"
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3.5 py-1 text-xs font-semibold text-blue-400">
            Built for JEE Main &amp; JEE Advanced 2028 Droppers
          </span>
          <h1 className="mt-5 font-display text-4xl font-bold tracking-tight text-[var(--text-primary)] sm:text-6xl">
            Your JEE preparation. <span className="text-[var(--accent-fg)]">One clear picture.</span>
          </h1>
          <p className="mt-5 text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
            Track your syllabus, analyze your mocks, manage backlogs, log mistakes, and build a smarter preparation
            routine for JEE Main and Advanced — offline-first and powered by your own Gemini AI key.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/auth?mode=signup"
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-500/20 transition hover:bg-[var(--accent-hover)]"
            >
              Get Started Free
              <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#preview"
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-6 py-3 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
            >
              Explore Dashboard
            </a>
          </div>
        </motion.div>

        {/* Interactive Product Preview */}
        <motion.div
          id="preview"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="mt-14 scroll-mt-20"
        >
          <InteractiveDemoPreview />
        </motion.div>
      </section>

      {/* Feature Overview Grid */}
      <section id="features" className="scroll-mt-20 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-fg)]">
              Complete JEE 2028 Operating System
            </span>
            <h2 className="mt-2 font-display text-3xl font-bold text-[var(--text-primary)]">
              Every module engineered for measurable score gains
            </h2>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 transition hover:border-[var(--border-strong)]"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-fg)]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-[var(--text-primary)]">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{f.desc}</p>
                </div>
              );
            })}
          </div>

          {/* Dedicated Module Highlights */}
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-400">
                <Calendar className="h-4 w-4" />
                Smart Study Planning &amp; Google Calendar
              </div>
              <h3 className="mt-2 text-xl font-bold">Daily &amp; weekly time blocking without AI surprises</h3>
              <p className="mt-2 text-sm text-[var(--text-secondary)]">
                Drag-and-drop tasks, recurring revision routines, explainable backlog priority scores, and optional
                Google Calendar two-way event sync where you approve every schedule change.
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                <Lock className="h-4 w-4" />
                Multi-User Privacy &amp; BYOK Security
              </div>
              <h3 className="mt-2 text-xl font-bold">Row Level Security + Server-Side AES-GCM Encryption</h3>
              <p className="mt-2 text-sm text-[var(--text-secondary)]">
                Your Gemini API key and Calendar refresh tokens are encrypted inside Supabase Edge Functions and never
                stored in browser localStorage or exposed to other accounts.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="scroll-mt-20 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h2 className="font-display text-3xl font-bold">How it works</h2>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {[
              {
                step: '01',
                title: 'Create your JEE 2028 workspace',
                desc: 'Sign up with email or Google OAuth, confirm your JEE Main & Advanced targets, and load your editable syllabus catalog.',
              },
              {
                step: '02',
                title: 'Track sessions, practice & mocks',
                desc: 'Run the persistent focus timer, log DPPs/PYQs, record Quizrr or coaching test results, and capture mistakes.',
              },
              {
                step: '03',
                title: 'Review deterministic analytics & AI guidance',
                desc: 'Spot weak chapters, clear prioritized backlogs, and consult your personal Gemini AI Mentor grounded in real records.',
              },
            ].map((item) => (
              <div key={item.step} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
                <span className="font-mono-num text-xs font-bold text-[var(--accent-fg)]">STEP {item.step}</span>
                <h3 className="mt-2 text-lg font-semibold">{item.title}</h3>
                <p className="mt-2 text-sm text-[var(--text-secondary)]">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h2 className="font-display text-3xl font-bold text-center">Frequently asked questions</h2>
          <div className="mt-8 space-y-3">
            {FAQS.map((item, i) => (
              <div key={item.q} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-semibold text-[var(--text-primary)]"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${
                      openFaq === i ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openFaq === i && (
                  <div className="border-t border-[var(--border-subtle)] px-5 py-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {item.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section id="about" className="scroll-mt-20 py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <div className="rounded-3xl border border-blue-500/30 bg-gradient-to-br from-blue-500/10 via-[var(--bg-card)] to-cyan-500/10 p-8 text-center sm:p-12">
            <Target className="mx-auto h-9 w-9 text-[var(--accent-fg)]" />
            <h2 className="mt-4 font-display text-3xl font-bold">Ready for disciplined JEE 2028 execution?</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-[var(--text-secondary)]">
              Installable as a PWA on desktop and mobile, completely offline-capable, and built specifically for serious
              JEE Main and JEE Advanced aspirants.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/auth?mode=signup"
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[var(--accent-hover)]"
              >
                Create your free account
                <CheckCircle2 className="h-4 w-4" />
              </Link>
              <Link
                to="/auth"
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-6 py-3 text-sm font-semibold text-[var(--text-primary)]"
              >
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </section>
      </main>

      <footer className="border-t border-[var(--border-subtle)] py-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-[var(--text-muted)] sm:px-6">
          <div className="flex items-center gap-3">
            <BrandLogo size={24} compact />
            <span>Independent JEE Main &amp; JEE Advanced 2028 workspace. Not affiliated with NTA or IITs.</span>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/auth" className="hover:text-[var(--text-primary)]">Sign in</Link>
            <a href="#preview" className="hover:text-[var(--text-primary)]">Live preview</a>
            <a href="#faq" className="hover:text-[var(--text-primary)]">FAQ</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
