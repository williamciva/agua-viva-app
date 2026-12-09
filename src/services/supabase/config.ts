export interface SupabaseEnvConfig {
  readonly url: string;
  readonly anonKey: string;
}

const PLACEHOLDER_URL = 'https://your-project-ref.supabase.co';
const PLACEHOLDER_KEY = 'your-supabase-anon-key';

export function readSupabaseEnvConfig(
  env: Readonly<Record<string, string | boolean | undefined>> = import.meta.env,
): SupabaseEnvConfig | null {
  const rawUrl = typeof env.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL.trim() : '';
  const rawAnonKey =
    typeof env.VITE_SUPABASE_ANON_KEY === 'string' ? env.VITE_SUPABASE_ANON_KEY.trim() : '';

  if (
    rawUrl.length === 0 ||
    rawAnonKey.length === 0 ||
    rawUrl === PLACEHOLDER_URL ||
    rawAnonKey === PLACEHOLDER_KEY
  ) {
    return null;
  }

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
  } catch {
    return null;
  }

  return {
    url: rawUrl,
    anonKey: rawAnonKey,
  };
}

export function isSupabaseConfigured(
  env: Readonly<Record<string, string | boolean | undefined>> = import.meta.env,
): boolean {
  return readSupabaseEnvConfig(env) !== null;
}
