import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = path.resolve(__dirname, '../..');
const MIGRATIONS_DIR = path.join(ROOT_DIR, 'supabase', 'migrations');
const SQL_TEST_FILE = path.join(ROOT_DIR, 'supabase', 'tests', 'rls.test.sql');

function readAllMigrationsSql(): string {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  return files.map((file) => fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8')).join('\n\n');
}

describe('PostgreSQL migrations, RLS, triggers, and RPC security invariants', () => {
  const sql = readAllMigrationsSql();

  it('enables Row Level Security on all 11 public tables', () => {
    const requiredTables = [
      'profiles',
      'members',
      'profile_members',
      'periods',
      'costs',
      'readings',
      'ledger_entries',
      'ledger_payments',
      'attachments',
      'audit_logs',
      'app_settings',
    ];

    for (const table of requiredTables) {
      expect(sql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
    }
  });

  it('sets search_path = public on every SECURITY DEFINER function', () => {
    const functionBlocks = sql.split(/CREATE OR REPLACE FUNCTION\s+/i).slice(1);
    const securityDefinerBlocks = functionBlocks.filter((block) =>
      /SECURITY DEFINER/i.test(block.split(/AS \$\$/i)[0] ?? ''),
    );

    expect(securityDefinerBlocks.length).toBeGreaterThanOrEqual(15);

    for (const block of securityDefinerBlocks) {
      const header = block.split(/AS \$\$/i)[0] ?? '';
      expect(header).toMatch(/SET search_path\s*=\s*public/i);
    }
  });

  it('forces auto-registered users to role=user and active=false via trigger on auth.users', () => {
    expect(sql).toContain('CREATE TRIGGER on_auth_user_created');
    expect(sql).toContain('AFTER INSERT ON auth.users');
    expect(sql).toMatch(
      /INSERT INTO public\.profiles\s*\(id,\s*email,\s*display_name,\s*avatar_url,\s*role,\s*active\)\s*VALUES\s*\(NEW\.id,\s*v_email,\s*v_display_name,\s*v_avatar_url,\s*'user',\s*false\)/i,
    );
    expect(sql).toContain('CREATE POLICY profiles_insert_deny');
  });

  it('enforces super_admin anti-lockout and admin RBAC boundaries in trigger and RPC', () => {
    expect(sql).toContain('CREATE TRIGGER trg_guard_profiles_update');
    expect(sql).toContain('Não é permitido alterar o próprio papel (proteção contra bloqueio).');
    expect(sql).toContain('Não é permitido desativar a própria conta (proteção contra bloqueio).');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.admin_update_user_access');
  });

  it('restricts app_settings writes exclusively to super_admin', () => {
    expect(sql).toMatch(
      /CREATE POLICY app_settings_insert_super_admin[\s\S]*?WITH CHECK \(public\.is_super_admin\(\)\)/,
    );
    expect(sql).toMatch(
      /CREATE POLICY app_settings_update_super_admin[\s\S]*?USING \(public\.is_super_admin\(\)\)[\s\S]*?WITH CHECK \(public\.is_super_admin\(\)\)/,
    );
    expect(sql).toMatch(/CREATE POLICY app_settings_delete_deny[\s\S]*?USING \(false\)/);
  });

  it('enforces append-only audit_logs denying UPDATE and DELETE', () => {
    expect(sql).toMatch(/CREATE POLICY audit_logs_update_deny[\s\S]*?USING \(false\)/);
    expect(sql).toMatch(/CREATE POLICY audit_logs_delete_deny[\s\S]*?USING \(false\)/);
  });

  it('enforces two-level period locks, exclusive super_admin unlock, and lock ordering constraint', () => {
    expect(sql).toContain('CONSTRAINT chk_locks_order CHECK (NOT (accounting_locked AND NOT readings_locked))');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.close_period_readings');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.unlock_period_readings');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.close_period_accounting');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.unlock_period_accounting');
    expect(sql).toMatch(/unlock_period_readings[\s\S]*?IF NOT public\.is_super_admin\(\)/);
    expect(sql).toMatch(/unlock_period_accounting[\s\S]*?IF NOT public\.is_super_admin\(\)/);
  });

  it('configures private storage bucket attachments (public=false, 2MB limit) with RLS on storage.objects', () => {
    expect(sql).toMatch(/INSERT INTO storage\.buckets[\s\S]*?'attachments'[\s\S]*?false,\s*2097152/i);
    expect(sql).toContain('CREATE POLICY storage_attachments_select_active');
    expect(sql).toContain('CREATE POLICY storage_attachments_insert_admin_unlocked');
    expect(sql).toContain('CREATE POLICY storage_attachments_update_deny');
    expect(sql).toContain('CREATE POLICY storage_attachments_delete_admin_unlocked');
  });

  it('provides live transactional SQL RLS test suite and executes it when SUPABASE_DB_URL is set', () => {
    const sqlTestContent = fs.readFileSync(SQL_TEST_FILE, 'utf8');
    expect(sqlTestContent).toContain('BEGIN;');
    expect(sqlTestContent).toContain('ROLLBACK;');
    expect(sqlTestContent).toContain('admin_update_user_access');
    expect(sqlTestContent).toContain('unlock_period_accounting');

    const dbUrl = process.env.SUPABASE_DB_URL?.trim();
    if (dbUrl) {
      execFileSync('psql', [dbUrl, '-v', 'ON_ERROR_STOP=1', '-f', SQL_TEST_FILE], {
        stdio: 'inherit',
      });
    }
  });
});
