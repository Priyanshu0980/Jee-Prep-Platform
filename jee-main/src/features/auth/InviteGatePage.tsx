import { useState } from 'react';
import { KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { useAuth } from '../../hooks/useAuth';

export function InviteGatePage() {
  const { user, accessStatus, claimOwnerAccess, claimInviteAccess, signOut } = useAuth();
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClaimOwner = async () => {
    setError(null);
    setBusy(true);
    try {
      await claimOwnerAccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim owner provisioning.');
    } finally {
      setBusy(false);
    }
  };

  const handleClaimInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setError(null);
    setBusy(true);
    try {
      await claimInviteAccess(inviteCode.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired invitation code.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg-primary)] px-4 py-10">
      <div className="ce-surface-card w-full max-w-md rounded-3xl p-7 sm:p-8">
        <BrandLogo size={34} />
        <h1 className="mt-5 font-display text-2xl font-bold text-[var(--text-primary)]">
          {accessStatus === 'owner_bootstrap' ? 'Provision Initial Owner' : 'Invitation Required'}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          Signed in as <span className="font-semibold text-[var(--text-primary)]">{user?.email}</span>. CanonEvent
          currently runs in invite-only access mode.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {accessStatus === 'owner_bootstrap' ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-[var(--accent-electric)]/30 bg-[var(--accent-soft)] p-4 text-xs text-[var(--accent-cyan)]">
              <p className="font-semibold">No workspace Owner provisioned yet.</p>
              <p className="mt-1 text-[var(--text-secondary)]">
                Claim initial Owner ownership for this deployment so you can invite additional members cleanly from
                Settings.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleClaimOwner()}
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--accent-electric)] disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" />
              {busy ? 'Provisioning Owner...' : 'Claim Owner Access'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleClaimInvite} className="mt-6 space-y-4">
            <div>
              <label htmlFor="ce-invite-code" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Invitation Code (e.g. CE-XXXXXXXX)
              </label>
              <input
                id="ce-invite-code"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="Paste invitation code"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2.5 font-mono-num text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !inviteCode.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--accent-electric)] disabled:opacity-60"
            >
              <KeyRound className="h-4 w-4" />
              {busy ? 'Verifying...' : 'Verify Invitation'}
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={() => void signOut(true)}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out &amp; switch Google account
        </button>
      </div>
    </main>
  );
}
