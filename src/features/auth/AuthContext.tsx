import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getSupabaseClientOrNull } from '@/services/supabase';
import {
  AuthContext,
  translateAuthError,
  type AuthContextValue,
  type ProfileRow,
} from './auth-context';

export function AuthProvider({ children }: { readonly children: ReactNode }) {
  const supabase = getSupabaseClientOrNull();
  const isConfigured = supabase !== null;

  const [loading, setLoading] = useState<boolean>(isConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [linkedMemberIds, setLinkedMemberIds] = useState<readonly string[]>([]);
  const loadedUserIdRef = useRef<string | null>(null);

  const loadProfileData = useCallback(
    async (userId: string) => {
      if (supabase === null) {
        return;
      }

      const [profileRes, linksRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
        supabase.from('profile_members').select('member_id').eq('profile_id', userId),
      ]);

      if (profileRes.error) {
        console.error('Erro ao carregar perfil:', profileRes.error.message);
        setProfile(null);
      } else {
        setProfile(profileRes.data);
        loadedUserIdRef.current = userId;
      }

      if (linksRes.error) {
        setLinkedMemberIds([]);
      } else {
        setLinkedMemberIds((linksRes.data ?? []).map((row) => row.member_id));
      }
    },
    [supabase],
  );

  useEffect(() => {
    if (supabase === null) {
      setLoading(false);
      return;
    }

    let isMounted = true;

    async function init() {
      const { data, error } = await supabase!.auth.getSession();
      if (!isMounted) {
        return;
      }
      if (error) {
        console.error('Erro ao obter sessão:', error.message);
        setSession(null);
        setProfile(null);
        setLinkedMemberIds([]);
        setLoading(false);
        return;
      }

      setSession(data.session);
      if (data.session?.user) {
        await loadProfileData(data.session.user.id);
      } else {
        setProfile(null);
        setLinkedMemberIds([]);
      }
      if (isMounted) {
        setLoading(false);
      }
    }

    void init();

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) {
        return;
      }
      setSession(nextSession);
      if (nextSession?.user) {
        const isSameLoadedUser = loadedUserIdRef.current === nextSession.user.id;
        if (!isSameLoadedUser) {
          setLoading(true);
        }
        void loadProfileData(nextSession.user.id).finally(() => {
          if (isMounted && !isSameLoadedUser) {
            setLoading(false);
          }
        });
      } else {
        loadedUserIdRef.current = null;
        setProfile(null);
        setLinkedMemberIds([]);
        setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [supabase, loadProfileData]);

  const signInWithGoogle = useCallback(async () => {
    if (supabase === null) {
      throw new Error('Supabase não configurado.');
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
      },
    });
    if (error) {
      throw new Error(translateAuthError(error.message));
    }
  }, [supabase]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      if (supabase === null) {
        throw new Error('Supabase não configurado.');
      }
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        throw new Error(translateAuthError(error.message));
      }
    },
    [supabase],
  );

  const signUpWithEmail = useCallback(
    async (displayName: string, email: string, password: string) => {
      if (supabase === null) {
        throw new Error('Supabase não configurado.');
      }
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: displayName.trim(),
          },
          emailRedirectTo: `${window.location.origin}/`,
        },
      });
      if (error) {
        throw new Error(translateAuthError(error.message));
      }
      return {
        needsEmailConfirmation: data.session === null,
      };
    },
    [supabase],
  );

  const resetPassword = useCallback(
    async (email: string) => {
      if (supabase === null) {
        throw new Error('Supabase não configurado.');
      }
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) {
        throw new Error(translateAuthError(error.message));
      }
    },
    [supabase],
  );

  const signOut = useCallback(async () => {
    if (supabase === null) {
      return;
    }
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setLinkedMemberIds([]);
  }, [supabase]);

  const refreshProfile = useCallback(async () => {
    if (session?.user) {
      await loadProfileData(session.user.id);
    }
  }, [session, loadProfileData]);

  const isActive = profile?.active === true;
  const role = isActive ? (profile?.role ?? null) : null;
  const isAdmin = role === 'admin' || role === 'super_admin';
  const isSuperAdmin = role === 'super_admin';

  const value = useMemo<AuthContextValue>(
    () => ({
      isConfigured,
      loading,
      session,
      profile,
      linkedMemberIds,
      role,
      isActive,
      isAdmin,
      isSuperAdmin,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      resetPassword,
      signOut,
      refreshProfile,
    }),
    [
      isConfigured,
      loading,
      session,
      profile,
      linkedMemberIds,
      role,
      isActive,
      isAdmin,
      isSuperAdmin,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      resetPassword,
      signOut,
      refreshProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
