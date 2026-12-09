import { describe, expect, it } from 'vitest';
import { isSupabaseConfigured, readSupabaseEnvConfig } from './config';

describe('Supabase env config', () => {
  it('returns null when variables are missing or placeholders', () => {
    expect(readSupabaseEnvConfig({})).toBeNull();
    expect(
      readSupabaseEnvConfig({
        VITE_SUPABASE_URL: 'https://your-project-ref.supabase.co',
        VITE_SUPABASE_ANON_KEY: 'your-supabase-anon-key',
      }),
    ).toBeNull();
    expect(
      readSupabaseEnvConfig({
        VITE_SUPABASE_URL: 'not-a-url',
        VITE_SUPABASE_ANON_KEY: 'anon-key',
      }),
    ).toBeNull();
    expect(
      readSupabaseEnvConfig({
        VITE_SUPABASE_URL: 'ftp://example.com',
        VITE_SUPABASE_ANON_KEY: 'anon-key',
      }),
    ).toBeNull();
    expect(isSupabaseConfigured({})).toBe(false);
  });

  it('returns trimmed config for valid Supabase URL and anon key', () => {
    const env = {
      VITE_SUPABASE_URL: ' https://abcdefgh.supabase.co ',
      VITE_SUPABASE_ANON_KEY: ' sb_publishable_test_key ',
    };
    expect(readSupabaseEnvConfig(env)).toEqual({
      url: 'https://abcdefgh.supabase.co',
      anonKey: 'sb_publishable_test_key',
    });
    expect(isSupabaseConfigured(env)).toBe(true);
  });
});
