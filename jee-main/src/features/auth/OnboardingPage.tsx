import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { useAuth } from '../../hooks/useAuth';
import { mutateLocalAndEnqueue } from '../../lib/offline/syncEngine';
import { profileOnboardingSchema } from '../../lib/validation/schemas';
import type { ExamType } from '../../types/domain';

const TIMEZONES = ['Asia/Kolkata', 'UTC', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'America/New_York'];

export function OnboardingPage() {
  const { user, profile, refreshProfile, seedInitialSyllabusIfEmpty } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [targetExams, setTargetExams] = useState<ExamType[]>(profile?.target_exams || ['JEE Main', 'JEE Advanced']);
  const [prepType, setPrepType] = useState<'Dropper' | 'Class 12' | 'Class 11' | 'Other'>(profile?.prep_type || 'Dropper');
  const [timezone, setTimezone] = useState(profile?.timezone || 'Asia/Kolkata');
  const [dailyGoal, setDailyGoal] = useState(profile?.daily_study_goal_hours || 10);
  const [coachingName, setCoachingName] = useState(profile?.coaching_name || '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const toggleExam = (exam: ExamType) => {
    setTargetExams((prev) =>
      prev.includes(exam) ? (prev.length > 1 ? prev.filter((x) => x !== exam) : prev) : [...prev, exam],
    );
  };

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    setError(null);

    const parsed = profileOnboardingSchema.safeParse({
      display_name: displayName,
      target_year: 2028,
      target_exams: targetExams,
      prep_type: prepType,
      timezone,
      daily_study_goal_hours: dailyGoal,
      coaching_name: coachingName,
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
        onboarding_completed: true,
      });
      await seedInitialSyllabusIfEmpty(user.id);
      await refreshProfile();
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save onboarding setup.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg-primary)] px-4 py-10">
      <div className="ce-surface-card w-full max-w-xl rounded-3xl p-6 sm:p-8">
        <BrandLogo size={34} animated />
        <h1 className="mt-5 font-display text-2xl font-bold text-[var(--text-primary)]">
          Set up your CanonEvent workspace
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Set your baseline targets. You can adjust everything anytime in Settings.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleComplete} className="mt-6 space-y-5">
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
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">Exam targets (2028)</span>
              <div className="flex gap-2">
                {(['JEE Main', 'JEE Advanced'] as const).map((exam) => {
                  const active = targetExams.includes(exam);
                  return (
                    <button
                      key={exam}
                      type="button"
                      onClick={() => toggleExam(exam)}
                      className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {exam}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="ob-prep" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Preparation track
              </label>
              <select
                id="ob-prep"
                value={prepType}
                onChange={(e) => setPrepType(e.target.value as typeof prepType)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 py-2.5 text-sm"
              >
                <option value="Dropper">Dropper (JEE 2028)</option>
                <option value="Class 12">Class 12</option>
                <option value="Class 11">Class 11</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ob-tz" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Timezone
              </label>
              <select
                id="ob-tz"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 py-2.5 text-sm"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ob-goal" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Daily study goal (hours)
              </label>
              <input
                id="ob-goal"
                type="number"
                min={1}
                max={18}
                step={0.5}
                value={dailyGoal}
                onChange={(e) => setDailyGoal(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ob-coach" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Coaching / Test series (optional)
            </label>
            <input
              id="ob-coach"
              value={coachingName}
              onChange={(e) => setCoachingName(e.target.value)}
              placeholder="e.g. MathonGo Quizrr + Offline Test Series"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {saving ? 'Setting up workspace...' : 'Launch JEE 2028 Dashboard'}
          </button>
        </form>
      </div>
    </main>
  );
}
