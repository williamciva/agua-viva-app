import type { Session } from '@supabase/supabase-js';
import { createContext, useContext } from 'react';
import type { Database, UserRole } from '@/services/supabase';

export type ProfileRow = Database['public']['Tables']['profiles']['Row'];

export interface AuthContextValue {
  readonly isConfigured: boolean;
  readonly loading: boolean;
  readonly session: Session | null;
  readonly profile: ProfileRow | null;
  readonly linkedMemberIds: readonly string[];
  readonly role: UserRole | null;
  readonly isActive: boolean;
  readonly isAdmin: boolean;
  readonly isSuperAdmin: boolean;
  readonly signInWithGoogle: () => Promise<void>;
  readonly signInWithEmail: (email: string, password: string) => Promise<void>;
  readonly signUpWithEmail: (
    displayName: string,
    email: string,
    password: string,
  ) => Promise<{ readonly needsEmailConfirmation: boolean }>;
  readonly resetPassword: (email: string) => Promise<void>;
  readonly signOut: () => Promise<void>;
  readonly refreshProfile: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (ctx === null) {
    throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
  }
  return ctx;
}

export function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'E-mail ou senha inválidos.';
  }
  if (lower.includes('user already registered')) {
    return 'Já existe uma conta cadastrada com este e-mail.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Confirme seu e-mail antes de entrar.';
  }
  if (lower.includes('password should be at least')) {
    return 'A senha deve ter pelo menos 6 caracteres.';
  }
  if (lower.includes('rate limit')) {
    return 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.';
  }
  return message;
}
