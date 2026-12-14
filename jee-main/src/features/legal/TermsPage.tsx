import { Link } from 'react-router-dom';
import { ArrowLeft, FileText } from 'lucide-react';
import { BrandLogo } from '../../components/ui/BrandLogo';

export function TermsPage() {
  return (
    <main className="min-h-screen bg-[var(--bg-primary)] px-4 py-10 text-[var(--text-primary)] sm:px-6">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center justify-between gap-4">
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            <ArrowLeft className="h-4 w-4" />
            Back to CanonEvent
          </Link>
          <BrandLogo size={26} compact />
        </div>

        <article className="ce-surface-card space-y-6 rounded-3xl p-7 sm:p-10">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--accent-cyan)]">
            <FileText className="h-4 w-4" />
            CanonEvent Legal · Terms of Service
          </div>
          <h1 className="font-display text-3xl font-bold">Terms of Service</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Template Version 1.0 · India Jurisdiction Framework · Legal counsel review recommended before commercial launch.
          </p>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">1. Service Scope</h2>
            <p>
              CanonEvent is a preparation tracking, study planning, and analytics workspace designed for JEE Main and
              JEE Advanced aspirants. CanonEvent is not an educational institution, coaching institute, question bank,
              or official examination authority (NTA / IIT).
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">2. No Exam Score, Rank, or Admission Guarantees</h2>
            <p>
              <strong>Explicit Disclaimer:</strong> CanonEvent, Myno AI, and Groq Insights provide tracking tools and
              statistical summaries based solely on user-entered records. CanonEvent makes zero warranties or guarantees
              regarding JEE Main/Advanced scores, percentiles, ranks, cutoffs, or college admission outcomes.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">3. Invite-Only Access &amp; User Responsibilities</h2>
            <p>
              Registration may operate under private invitation control. You are responsible for maintaining the
              confidentiality of your Google account, authenticator MFA credentials, recovery codes, and any personal
              Gemini API key you choose to supply. Do not attempt to bypass Row Level Security, invite gates, or access
              another student&apos;s private preparation data.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">4. AI-Generated Content &amp; Third-Party Services</h2>
            <p>
              Responses from Myno AI (Gemini) and Groq Insights are automated analytical aids and may occasionally
              contain mistakes. You should verify scientific formulas, syllabus notices against official NTA/IIT
              bulletins, and any major schedule adjustments before acting. External shortcuts (such as Quizrr and Marks
              App) and Google Calendar integrations remain governed by their respective providers&apos; terms.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">5. Availability, Termination &amp; Governing Law</h2>
            <p>
              CanonEvent is provided on an &ldquo;as is&rdquo; basis subject to Supabase/Vercel provider quotas and
              scheduled maintenance. You may terminate your account anytime via Settings -&gt; Delete Account. These Terms
              are governed by the laws of India, subject to the jurisdiction configured below by the operator.
            </p>
          </section>

          <section className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
            <strong>Operator Configuration Notice (Replace Before Public Release):</strong> Service Operator:{' '}
            <code className="font-mono-num">[OPERATOR_LEGAL_NAME]</code> · Support Email:{' '}
            <code className="font-mono-num">[OPERATOR_SUPPORT_EMAIL]</code> · Courts Jurisdiction:{' '}
            <code className="font-mono-num">[CITY_STATE_INDIA]</code>
          </section>
        </article>
      </div>
    </main>
  );
}
