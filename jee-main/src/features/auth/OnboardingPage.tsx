import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { useAuth } from '../../hooks/useAuth';
import { mutateLocalAndEnqueue } from '../../lib/offline/syncEngine';
import { profileOnboardingSchema } from '../../lib/validation/schemas';
import { trackProductEvent } from '../../services/analyticsTracker';
import { db } from '../../lib/offline/db';
import type { ExamType, Subject } from '../../types/domain';

const TIMEZONES = ['Asia/Kolkata', 'UTC', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'America/New_York'];

export function OnboardingPage() {
  const { user, profile, refreshProfile, seedInitialSyllabusIfEmpty } = useAuth();
  const navigate = useNavigate();

  const googleDefaultName =
    (user?.user_metadata?.full_name as string | undefined) ||
    (user?.user_metadata?.name as string | undefined) ||
    profile?.display_name ||
    '';

  const [displayName, setDisplayName] = useState(googleDefaultName);
  const [prepType, setPrepType] = useState<'Dropper' | 'Class 12' | 'Class 11' | 'Other'>(profile?.prep_type || 'Dropper');
  const [targetExams, setTargetExams] = useState<ExamType[]>(profile?.target_exams || ['JEE Main', 'JEE Advanced']);
  const [targetYear, setTargetYear] = useState<number>(profile?.target_year || 2028);
  const [coachingName, setCoachingName] = useState(profile?.coaching_name || '');
  const [dailyGoal, setDailyGoal] = useState(profile?.daily_study_goal_hours || 10);
  const [strongestSub, setStrongestSub] = useState<Subject>('Physics');
  const [weakestSub, setWeakestSub] = useState<Subject>('Chemistry');
  const [mentoringStyle, setMentoringStyle] = useState<'balanced' | 'strict' | 'supportive' | 'analytical'>('balanced');
  const [timezone, setTimezone] = useState(profile?.timezone || 'Asia/Kolkata');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const toggleExam = (exam: ExamType) => {
    setTargetExams((prev) =>
      prev.includes(exam) ? (prev.length > 1 ? prev.filter((x) => x !== exam) : prev) : [...prev, exam],
    );
  };

  const finishOnboarding = async (skipOptionals = false) => {
    if (!user || !profile) return;
    setError(null);

    const parsed = profileOnboardingSchema.safeParse({
      display_name: displayName.trim() || googleDefaultName || 'Aspirant',
      target_year: 2028,
      target_exams: targetExams,
      prep_type: prepType,
      timezone,
      daily_study_goal_hours: dailyGoal,
      coaching_name: skipOptionals ? '' : coachingName,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Please check your profile details.');
      return;
    }

    setSaving(true);
    try {
      await mutateLocalAndEnqueue(user.id, 'profiles', user.id, 'upsert', {
        ...profile,
        ...parsed.data,
        target_year: targetYear,
        onboarding_completed: true,
      });

      if (!skipOptionals) {
        const now = new Date().toISOString();
        const memories = [
          {
            id: crypto.randomUUID(),
            user_id: user.id,
            category: 'strength' as const,
            content: `Strongest subject: ${strongestSub}`,
            source: 'user' as const,
            version: 1,
            updated_at: now,
            deleted_at: null,
          },
          {
            id: crypto.randomUUID(),
            user_id: user.id,
            category: 'weakness' as const,
            content: `Focus needed in: ${weakestSub}`,
            source: 'user' as const,
            version: 1,
            updated_at: now,
            deleted_at: null,
          },
          {
            id: crypto.randomUUID(),
            user_id: user.id,
            category: 'preference' as const,
            content: `Preferred Myno mentoring style: ${mentoringStyle}`,
            source: 'user' as const,
            version: 1,
            updated_at: now,
            deleted_at: null,
          },
        ];
        await db.ai_memories.bulkPut(memories);
      }

      await seedInitialSyllabusIfEmpty(user.id);
      await refreshProfile();
      trackProductEvent('onboarding_completed', { prep_type: prepType });
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save onboarding setup.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg-primary)] px-4 py-10">
      <div className="ce-surface-card w-full max-w-2xl rounded-3xl p-6 sm:p-8">
        <div className="flex items-center justify-between gap-3">
          <BrandLogo size={34} animated />
          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1 text-xs font-medium text-[var(--accent-cyan)]">
            ~2 min quick setup
          </span>
        </div>

        <h1 className="mt-5 font-display text-2xl font-bold text-[var(--text-primary)]">
          Personalize your CanonEvent command centre
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Your Google profile details are prefilled. Skip optional fields anytime and refine later in Settings.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void finishOnboarding(false);
          }}
          className="mt-6 space-y-5"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ob-name" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Display name
              </label>
              <input
                id="ob-name"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your name"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="ob-prep" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Preparation type
              </label>
              <select
                id="ob-prep"
                value={prepType}
                onChange={(e) => setPrepType(e.target.value as typeof prepType)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-sm"
              >
                <option value="Dropper">Dropper</option>
                <option value="Class 12">Class 12</option>
                <option value="Class 11">Class 11</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">Exam targets</span>
              <div className="flex gap-2">
                {(['JEE Main', 'JEE Advanced'] as ExamType[]).map((ex) => {
                  const active = targetExams.includes(ex);
                  return (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => toggleExam(ex)}
                      className={`flex-1 rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                        active
                          ? 'border-[var(--accent-electric)] bg-[var(--accent-soft)] text-[var(--accent-cyan)]'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {ex === 'JEE Main' ? 'Main' : 'Adv'}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="ob-year" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Target year
              </label>
              <select
                id="ob-year"
                value={targetYear}
                onChange={(e) => setTargetYear(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-sm"
              >
                <option value={2027}>2027</option>
                <option value={2028}>2028</option>
                <option value={2029}>2029</option>
              </select>
            </div>

            <div>
              <label htmlFor="ob-goal" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Daily study target (hours)
              </label>
              <input
                id="ob-goal"
                type="number"
                min={1}
                max={16}
                step={0.5}
                value={dailyGoal}
                onChange={(e) => setDailyGoal(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2.5 font-mono-num text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ob-coaching" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Coaching / test series (optional)
              </label>
              <input
                id="ob-coaching"
                value={coachingName}
                onChange={(e) => setCoachingName(e.target.value)}
                placeholder="e.g. Mathongo Quizrr, Allen, Self-study"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="ob-tz" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Timezone
              </label>
              <select
                id="ob-tz"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-sm"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="ob-strong" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Strongest subject (optional)
              </label>
              <select
                id="ob-strong"
                value={strongestSub}
                onChange={(e) => setStrongestSub(e.target.value as Subject)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-2 text-sm"
              >
                <option value="Physics">Physics</option>
                <option value="Chemistry">Chemistry</option>
                <option value="Mathematics">Mathematics</option>
              </select>
            </div>
            <div>
              <label htmlFor="ob-weak" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Weakest subject (optional)
              </label>
              <select
                id="ob-weak"
                value={weakestSub}
                onChange={(e) => setWeakestSub(e.target.value as Subject)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-2 text-sm"
              >
                <option value="Physics">Physics</option>
                <option value="Chemistry">Chemistry</option>
                <option value="Mathematics">Mathematics</option>
              </select>
            </div>
            <div>
              <label htmlFor="ob-mentor" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Myno mentoring style
              </label>
              <select
                id="ob-mentor"
                value={mentoringStyle}
                onChange={(e) => setMentoringStyle(e.target.value as typeof mentoringStyle)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-2 text-sm"
              >
                <option value="balanced">Balanced Mentor (Default)</option>
                <option value="analytical">Analytical &amp; Data-First</option>
                <option value="strict">Strict Accountability</option>
                <option value="supportive">Supportive Coach</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => void finishOnboarding(true)}
              disabled={saving}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Skip optional fields &amp; enter dashboard
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--accent-electric)] disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              {saving ? 'Preparing Workspace...' : 'Enter CanonEvent'}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
