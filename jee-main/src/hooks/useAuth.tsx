import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  getAuthRedirectUrl,
  isInviteOnlyEnabled,
  isSupabaseConfigured,
  supabase,
} from '../lib/supabase/client';
import { clearAllLocalDataForUser, db } from '../lib/offline/db';
import { getPendingOutboxCount, pullUserSnapshotFromSupabase, syncOutbox } from '../lib/offline/syncEngine';
import { DEFAULT_JEE_CATALOG, SYLLABUS_VERSION } from '../data/jeeSyllabusCatalog';
import { checkAccessGrant, claimInitialOwner, claimInviteCode } from '../services/platformService';
import type { UserProfile } from '../types/domain';
import { useAppStore } from '../stores/useAppStore';

export type AccessGateStatus = 'checking' | 'allowed' | 'invite_required' | 'owner_bootstrap';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  loading: boolean;
  loadingStage: string;
  authError: string | null;
  supabaseReady: boolean;
  accessStatus: AccessGateStatus;
  accessRole: 'owner' | 'admin' | 'member' | null;
  signInWithGoogle: () => Promise<void>;
  claimOwnerAccess: () => Promise<void>;
  claimInviteAccess: (inviteCode: string) => Promise<void>;
  retryBootstrap: () => Promise<void>;
  signOut: (forceDiscardUnsynced?: boolean) => Promise<{ blockedByUnsynced: boolean; pendingCount: number }>;
  refreshProfile: () => Promise<void>;
  seedInitialSyllabusIfEmpty: (userId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingStage, setLoadingStage] = useState('Initializing CanonEvent');
  const [authError, setAuthError] = useState<string | null>(null);
  const [accessStatus, setAccessStatus] = useState<AccessGateStatus>('allowed');
  const [accessRole, setAccessRole] = useState<'owner' | 'admin' | 'member' | null>(null);
  const { setTheme, setAccent, setDensity } = useAppStore();

  const verifyInviteAccess = useCallback(async () => {
    if (!isInviteOnlyEnabled || !isSupabaseConfigured || !navigator.onLine) {
      setAccessStatus('allowed');
      return 'allowed' as AccessGateStatus;
    }
    try {
      const grant = await checkAccessGrant();
      if (grant.allowed) {
        setAccessStatus('allowed');
        setAccessRole(grant.role);
        return 'allowed' as AccessGateStatus;
      }
      const next: AccessGateStatus = grant.bootstrapOwnerAvailable ? 'owner_bootstrap' : 'invite_required';
      setAccessStatus(next);
      setAccessRole(null);
      return next;
    } catch {
      // If auth-access Edge Function hasn't been deployed yet on fresh setup, fall back transparently
      setAccessStatus('allowed');
      return 'allowed' as AccessGateStatus;
    }
  }, []);

  const loadLocalProfile = useCallback(
    async (uid: string, authUser?: User | null) => {
      let local = await db.profiles.get(uid);
      if (!local && supabase && navigator.onLine) {
        const { data } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
        if (data) {
          local = data as UserProfile;
          await db.profiles.put(local);
        }
      }
      if (!local) {
        const fallbackName =
          (authUser?.user_metadata?.full_name as string | undefined) ||
          (authUser?.user_metadata?.name as string | undefined) ||
          authUser?.email?.split('@')[0] ||
          'Aspirant';
        local = {
          id: uid,
          display_name: fallbackName,
          target_year: 2028,
          target_exams: ['JEE Main', 'JEE Advanced'],
          prep_type: 'Dropper',
          timezone: 'Asia/Kolkata',
          daily_study_goal_hours: 10,
          coaching_name: '',
          target_main_score: null,
          target_adv_score: null,
          jee_main_date: '2028-01-22',
          jee_adv_date: '2028-05-21',
          onboarding_completed: false,
          sleep_module_enabled: true,
          sleep_goal_hours: 7.5,
          theme: 'dark',
          accent: 'electric-blue',
          density: 'comfortable',
          version: 1,
          updated_at: new Date().toISOString(),
        };
        await db.profiles.put(local);
      }
      setProfile(local);
      if (local.theme) setTheme(local.theme);
      if (local.accent) setAccent(local.accent);
      if (local.density) setDensity(local.density);
    },
    [setAccent, setDensity, setTheme],
  );

  const seedInitialSyllabusIfEmpty = useCallback(async (uid: string) => {
    const existingCount = await db.syllabus_chapters
      .where('user_id')
      .equals(uid)
      .and((c) => !c.deleted_at)
      .count();
    if (existingCount > 0) return;

    const now = new Date().toISOString();
    const rows = DEFAULT_JEE_CATALOG.map((item, idx) => ({
      id: crypto.randomUUID(),
      user_id: uid,
      subject: item.subject,
      division: item.division ?? 'General',
      name: item.name,
      unit_name: item.unit_name,
      syllabus_version: SYLLABUS_VERSION,
      is_main: item.is_main,
      is_advanced: item.is_advanced,
      weightage_tier: item.weightage_tier,
      topics: item.topics,
      sort_order: idx + 1,
      version: 1,
      updated_at: now,
      deleted_at: null,
    }));

    await db.syllabus_chapters.bulkPut(rows);
    await db.outbox.bulkPut(
      rows.map((r) => ({
        op_id: crypto.randomUUID(),
        user_id: uid,
        table: 'syllabus_chapters' as const,
        record_id: r.id,
        operation: 'upsert' as const,
        payload: r as unknown as Record<string, unknown>,
        client_timestamp: now,
        retry_count: 0,
        status: 'pending' as const,
      })),
    );
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    await loadLocalProfile(user.id, user);
  }, [loadLocalProfile, user]);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    setAuthError(null);
    setLoadingStage('Initializing CanonEvent');

    if (!supabase) {
      setLoading(false);
      return;
    }

    // Never allow infinite loading screen — 10s failsafe timeout
    const timeoutId = setTimeout(() => {
      setLoading(false);
      setAuthError('Session check timed out. Retry or continue offline if already signed in.');
    }, 10000);

    try {
      setLoadingStage('Securing your session');
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;

      const s = data.session ?? null;
      setSession(s);
      setUser(s?.user ?? null);

      if (s?.user) {
        setLoadingStage('Connecting to your preparation data');
        await verifyInviteAccess();
        await loadLocalProfile(s.user.id, s.user);
        if (navigator.onLine) {
          await pullUserSnapshotFromSupabase(s.user.id).catch(() => {});
          await loadLocalProfile(s.user.id, s.user);
        }
        setLoadingStage('Preparing your dashboard');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to restore session.');
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  }, [loadLocalProfile, verifyInviteAccess]);

  useEffect(() => {
    void bootstrap();

    if (!supabase) return;

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        await verifyInviteAccess();
        await loadLocalProfile(nextSession.user.id, nextSession.user);
      } else {
        setProfile(null);
        setAccessStatus('allowed');
        setAccessRole(null);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [bootstrap, loadLocalProfile, verifyInviteAccess]);

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) {
      throw new Error('Supabase credentials are not configured in this environment yet.');
    }
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: getAuthRedirectUrl('/auth/callback'),
        scopes: 'openid email profile',
        queryParams: {
          prompt: 'select_account',
        },
      },
    });
    if (error) {
      if (/provider is not enabled|unsupported provider/i.test(error.message)) {
        throw new Error(
          'Google OAuth is not enabled in this Supabase project yet. Configure Google Client ID & Secret in Supabase Dashboard -> Authentication -> Providers -> Google.',
        );
      }
      throw error;
    }
    if (!data?.url) {
      throw new Error('Could not initiate Google OAuth redirect.');
    }
  }, []);

  const claimOwnerAccess = useCallback(async () => {
    const res = await claimInitialOwner();
    if (res.allowed) {
      setAccessStatus('allowed');
      setAccessRole('owner');
    }
  }, []);

  const claimInviteAccess = useCallback(async (inviteCode: string) => {
    const res = await claimInviteCode(inviteCode);
    if (res.allowed) {
      setAccessStatus('allowed');
      setAccessRole((res.role as 'owner' | 'admin' | 'member') || 'member');
    }
  }, []);

  const signOut = useCallback(
    async (forceDiscardUnsynced = false) => {
      if (user) {
        if (navigator.onLine) {
          await syncOutbox(user.id).catch(() => {});
        }
        const pendingCount = await getPendingOutboxCount(user.id);
        if (pendingCount > 0 && !forceDiscardUnsynced) {
          return { blockedByUnsynced: true, pendingCount };
        }
        await clearAllLocalDataForUser(user.id).catch(() => {});
      }
      if (supabase) {
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      }
      try {
        localStorage.removeItem('canonevent-supabase-auth');
      } catch {
        // ignore
      }
      setSession(null);
      setUser(null);
      setProfile(null);
      setAccessStatus('allowed');
      setAccessRole(null);
      return { blockedByUnsynced: false, pendingCount: 0 };
    },
    [user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        loadingStage,
        authError,
        supabaseReady: isSupabaseConfigured,
        accessStatus,
        accessRole,
        signInWithGoogle,
        claimOwnerAccess,
        claimInviteAccess,
        retryBootstrap: bootstrap,
        signOut,
        refreshProfile,
        seedInitialSyllabusIfEmpty,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
