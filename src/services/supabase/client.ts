import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { readSupabaseEnvConfig } from './config';
import type { Database } from './database.types';

export type TypedSupabaseClient = SupabaseClient<Database>;

let cachedClient: TypedSupabaseClient | null = null;

/**
 * Returns the online-only Supabase client configured from Vite public env vars.
 * Returns null if `.env.local` has not been configured yet.
 */
export function getSupabaseClientOrNull(): TypedSupabaseClient | null {
  if (cachedClient !== null) {
    return cachedClient;
  }

  const config = readSupabaseEnvConfig();
  if (config === null) {
    return null;
  }

  cachedClient = createClient<Database>(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  return cachedClient;
}

/**
 * Returns the configured Supabase client or throws a descriptive pt-BR error.
 */
export function getSupabaseClient(): TypedSupabaseClient {
  const client = getSupabaseClientOrNull();
  if (client === null) {
    throw new Error(
      'Supabase não configurado. Copie `.env.example` para `.env.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.',
    );
  }
  return client;
}

export const supabase = getSupabaseClientOrNull();
