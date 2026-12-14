import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../../components/ui/BrandLogo';

export function PrivacyPolicyPage() {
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
            <ShieldCheck className="h-4 w-4" />
            CanonEvent Legal · Privacy Policy
          </div>
          <h1 className="font-display text-3xl font-bold">Privacy Policy</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Template Version 1.0 · Requires operator contact &amp; legal entity review prior to broad public launch.
          </p>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">1. Information We Collect</h2>
            <p>
              <strong>Google Authentication &amp; Profile:</strong> Name, email address, and profile picture URL received
              through Supabase Auth Google OAuth (<code className="font-mono-num">openid email profile</code>).
            </p>
            <p>
              <strong>Academic Preparation Records:</strong> Syllabus completion, study session durations, breaks, practice
              logs, mock test scores, uploaded scorecards, mistake records, planner schedules, and Myno memories you choose
              to record.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">2. Third-Party Processors &amp; Exact Data Scope</h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong>Supabase (Database, Auth, Storage, Edge Functions):</strong> Stores all preparation records,
                user accounts, and private uploaded attachments behind PostgreSQL Row Level Security.
              </li>
              <li>
                <strong>Google Gemini (User-Supplied BYOK):</strong> Your personal Gemini API key is encrypted at rest
                using server-side AES-GCM and used only when you invoke Myno AI. Selected tracker context you authorize
                is transmitted to Google&apos;s Gemini API to generate responses.
              </li>
              <li>
                <strong>Groq Insights Engine:</strong> Receives only privacy-filtered, pre-calculated summary statistics
                (never your email address, name, API keys, or raw attachments) when generating insight cards or reports.
              </li>
              <li>
                <strong>Resend (Optional Email):</strong> Sends welcome, security, invitation, or opted-in report digest
                emails using your account email address when configured.
              </li>
              <li>
                <strong>PostHog (Product Telemetry):</strong> If enabled by your consent, collects non-academic feature
                usage counts. Academic scores, chapters, AI prompts, and API keys are strictly excluded.{' '}
                <strong>Session Replay stays OFF by default</strong> unless you grant explicit separate opt-in consent
                in Settings; authentication and API-key screens are masked.
              </li>
              <li>
                <strong>Vercel:</strong> Hosts static application bundles and handles standard HTTP edge requests.
              </li>
            </ul>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">3. Cookies &amp; Local Offline Storage</h2>
            <p>
              CanonEvent uses browser IndexedDB and local storage strictly for authenticated PKCE session persistence,
              selected theme preference, active study timer recovery, and offline sync queuing. Signing out clears your
              user-scoped IndexedDB records cleanly once synced.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">4. Shared Workspaces &amp; Isolation</h2>
            <p>
              Every user starts in a private personal workspace. Personal preparation data, personal AI memories, and
              encrypted API keys are never exposed to Shared Workspace members. Only records explicitly created inside a
              Shared Workspace are visible to authorized members of that workspace.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">5. Backups, Retention, Minors &amp; Your Rights</h2>
            <p>
              You may export a complete JSON/CSV archive of your non-secret records, trigger account deletion in Settings
              (which cascades removal across user-owned PostgreSQL records), or withdraw optional analytics/email
              consents anytime. If an aspirant is a minor under applicable Indian law (Digital Personal Data Protection
              Act, 2023), verifiable parent/guardian consent should be arranged by the operator before onboarding.
            </p>
          </section>

          <section className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
            <strong>Operator Configuration Notice (Replace Before Public Release):</strong> Contact Email:{' '}
            <code className="font-mono-num">[OPERATOR_PRIVACY_EMAIL]</code> · Grievance Officer / Operator:{' '}
            <code className="font-mono-num">[OPERATOR_LEGAL_NAME_AND_CITY_INDIA]</code>
          </section>
        </article>
      </div>
    </main>
  );
}
