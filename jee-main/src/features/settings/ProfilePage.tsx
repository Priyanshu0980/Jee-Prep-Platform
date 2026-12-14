import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Mail, Settings, Shield, User } from 'lucide-react';
import { Badge, Card } from '../../components/ui/Card';
import { useAuth } from '../../hooks/useAuth';
import { mutateLocalAndEnqueue } from '../../lib/offline/syncEngine';

export function ProfilePage() {
  const { user, profile, accessRole, refreshProfile } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [coachingName, setCoachingName] = useState(profile?.coaching_name || '');
  const [saved, setSaved] = useState(false);

  const avatarUrl =
    (user?.user_metadata?.avatar_url as string | undefined) ||
    (user?.user_metadata?.picture as string | undefined) ||
    '';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    await mutateLocalAndEnqueue(user.id, 'profiles', user.id, 'upsert', {
      ...profile,
      display_name: displayName.trim() || profile.display_name,
      coaching_name: coachingName.trim(),
    });
    await refreshProfile();
    setSaved(true);
    setTimeout(() => setSaved(false), 2400);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Profile</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Your Google identity metadata and personal JEE preparation baseline.
          </p>
        </div>
        <Link
          to="/app/settings"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-2 text-xs font-semibold hover:border-[var(--border-strong)]"
        >
          <Settings className="h-3.5 w-3.5" />
          Open Settings &amp; Security
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="space-y-4">
          <div className="flex items-center gap-3.5">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={profile?.display_name || 'Google Profile'}
                className="h-14 w-14 rounded-2xl border border-[var(--border-subtle)] object-cover"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--accent-soft)] text-[var(--accent-cyan)]">
                <User className="h-6 w-6" />
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate font-display text-base font-bold text-[var(--text-primary)]">
                {profile?.display_name || user?.email?.split('@')[0] || 'Aspirant'}
              </div>
              <div className="flex items-center gap-1 truncate text-xs text-[var(--text-secondary)]">
                <Mail className="h-3 w-3 shrink-0" />
                {user?.email}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Badge tone="accent">{accessRole ? `Role: ${accessRole}` : 'Member'}</Badge>
            <Badge tone="ok">Google OAuth Verified</Badge>
          </div>

          <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-secondary)]">
            <div>Prep Type: <strong>{profile?.prep_type || 'Dropper'}</strong></div>
            <div>Target Exam: <strong>{profile?.target_exams?.join(' + ') || 'JEE Main & Advanced'}</strong></div>
            <div>Target Year: <strong className="font-mono-num">{profile?.target_year || 2028}</strong></div>
            <div>Daily Target: <strong className="font-mono-num">{profile?.daily_study_goal_hours || 10}h</strong></div>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <h2 className="font-display text-base font-bold">Edit Display Identity</h2>
          <form onSubmit={handleSave} className="mt-4 space-y-4">
            <div>
              <label htmlFor="prof-name" className="mb-1 block text-xs text-[var(--text-secondary)]">
                Display Name (shown only to you &amp; shared workspaces)
              </label>
              <input
                id="prof-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="prof-coach" className="mb-1 block text-xs text-[var(--text-secondary)]">
                Coaching / Test Series
              </label>
              <input
                id="prof-coach"
                value={coachingName}
                onChange={(e) => setCoachingName(e.target.value)}
                placeholder="e.g. Mathongo Quizrr, Allen, Self-study"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
                {saved && (
                  <>
                    <CheckCircle2 className="h-4 w-4" /> Profile saved cleanly
                  </>
                )}
              </span>
              <button
                type="submit"
                className="rounded-xl bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-electric)]"
              >
                Save Profile
              </button>
            </div>
          </form>

          <div className="mt-6 flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-secondary)]">
            <Shield className="h-4 w-4 shrink-0 text-[var(--accent-cyan)]" />
            <span>
              Your display name is never forced to the landing page demo persona (&ldquo;Harsh&rdquo;). Configure MFA,
              recovery codes, and API keys inside Settings.
            </span>
          </div>
        </Card>
      </div>
    </div>
  );
}
