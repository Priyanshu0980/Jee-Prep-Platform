import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getAuthRedirectUrl, isSupabaseConfigured, supabase } from '../lib/supabase/client';
import { clearAllLocalDataForUser, db } from '../lib/offline/db';
import { getPendingOutboxCount, pullUserSnapshotFromSupabase, syncOutbox } from '../lib/offline/syncEngine';
import { DEFAULT_JEE_CATALOG, SYLLABUS_VERSION } from '../data/jeeSyllabusCatalog';
import type { UserProfile } from '../types/domain';
import { useAppStore } from '../stores/useAppStore';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  loading: boolean;
  supabaseReady: boolean;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, displayName?: string) => Promise<{ needsEmailConfirmation: boolean }>;
  signInWithGoogle: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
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
  const { setTheme, setAccent, setDensity } = useAppStore();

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

  useEffect(() => {
    let mounted = true;

    async function bootstrap() {
      if (!supabase) {
        if (mounted) setLoading(false);
        return;
      }
      try {
        const { data } = await supabase.auth.getSession();
        if (!mounted) return;
        const s = data.session ?? null;
        setSession(s);
        setUser(s?.user ?? null);

        if (s?.user) {
          await loadLocalProfile(s.user.id, s.user);
          if (navigator.onLine) {
            await pullUserSnapshotFromSupabase(s.user.id).catch(() => {});
            await loadLocalProfile(s.user.id, s.user);
          }
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    bootstrap();

    if (!supabase) return () => { mounted = false; };

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        await loadLocalProfile(nextSession.user.id, nextSession.user);
      } else {
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadLocalProfile]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    if (!supabase) throw new Error('Supabase is not configured. Check your environment variables.');
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
    if (data.user) {
      await pullUserSnapshotFromSupabase(data.user.id).catch(() => {});
      await loadLocalProfile(data.user.id, data.user);
    }
  }, [loadLocalProfile]);

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName?: string) => {
      if (!supabase) throw new Error('Supabase is not configured. Check your environment variables.');
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: getAuthRedirectUrl('/auth/callback'),
          data: displayName ? { full_name: displayName.trim(), name: displayName.trim() } : undefined,
        },
      });
      if (error) throw error;
      if (data.user && data.session) {
        await loadLocalProfile(data.user.id, data.user);
        return { needsEmailConfirmation: false };
      }
      return { needsEmailConfirmation: true };
    },
    [loadLocalProfile],
  );

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: getAuthRedirectUrl('/auth/callback'),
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

  const sendPasswordReset = useCallback(async (email: string) => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: getAuthRedirectUrl('/auth/callback?type=recovery'),
    });
    if (error) throw error;
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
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
        // Clear user-specific local cache on logout so another user on this device never sees private data
        await clearAllLocalDataForUser(user.id).catch(() => {});
      }
      if (supabase) {
        await supabase.auth.signOut({ scope: 'local' });
      }
      setSession(null);
      setUser(null);
      setProfile(null);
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
        supabaseReady: isSupabaseConfigured,
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        sendPasswordReset,
        updatePassword,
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
