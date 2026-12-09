import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../src/services/supabase/database.types';
import {
  SEED_COSTS,
  SEED_LEDGER_ENTRIES,
  SEED_LEDGER_PAYMENTS,
  SEED_MEMBERS,
  SEED_PERIODS,
  SEED_READINGS,
} from './historical-data';

function loadEnvLocal(): void {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) {
    return;
  }

  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith('#')) {
      continue;
    }
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const key = line.slice(0, eqIndex).trim();
    const value = line
      .slice(eqIndex + 1)
      .trim()
      .replace(/^["']|["']$/g, '');
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

async function runSeed(): Promise<void> {
  loadEnvLocal();

  const supabaseUrl = process.env.VITE_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const bootstrapEmail = process.env.SEED_SUPER_ADMIN_EMAIL?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      'Defina VITE_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no arquivo .env.local (ou variáveis de ambiente) para executar o seed.',
    );
  }

  const supabase = createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  // Optional bootstrap: promote SEED_SUPER_ADMIN_EMAIL to super_admin + active=true
  if (bootstrapEmail) {
    const { error: bootError } = await supabase
      .from('profiles')
      .update({ role: 'super_admin', active: true })
      .eq('email', bootstrapEmail);

    if (bootError) {
      throw new Error(`Erro ao promover super_admin (${bootstrapEmail}): ${bootError.message}`);
    }
  }

  // Locate a super_admin profile to attribute historical records
  const { data: superAdmin, error: adminErr } = await supabase
    .from('profiles')
    .select('id, email')
    .eq('role', 'super_admin')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (adminErr) {
    throw new Error(`Erro ao consultar super_admin: ${adminErr.message}`);
  }
  if (!superAdmin) {
    throw new Error(
      'Nenhum perfil super_admin encontrado em public.profiles. Crie sua conta no app e promova-a (ou informe SEED_SUPER_ADMIN_EMAIL no .env.local).',
    );
  }

  const actorId = superAdmin.id;
  const nowIso = new Date().toISOString();

  // 1. Members (16)
  const { error: membersErr } = await supabase
    .from('members')
    .upsert(
      SEED_MEMBERS.map((m) => ({
        id: m.id,
        name: m.name,
        type: m.type,
        sort_order: m.sort_order,
        active: m.active,
      })),
      { onConflict: 'id' },
    );
  if (membersErr) {
    throw new Error(`Erro ao importar sócios: ${membersErr.message}`);
  }

  // 2. Periods (5)
  const { error: periodsErr } = await supabase
    .from('periods')
    .upsert(
      SEED_PERIODS.map((p) => ({
        id: p.id,
        label: p.label,
        reference_date: p.reference_date,
        due_date: p.due_date,
        kind: p.kind,
        status: p.status,
        readings_locked: p.readings_locked,
        readings_closed_at: nowIso,
        readings_closed_by: actorId,
        accounting_locked: p.accounting_locked,
        accounting_closed_at: p.accounting_locked ? nowIso : null,
        accounting_closed_by: p.accounting_locked ? actorId : null,
        total_cost_cents: p.total_cost_cents,
        total_consumption_liters: p.total_consumption_liters,
        rate_per_m3_cents: p.rate_per_m3_cents,
        notes: p.notes,
      })),
      { onConflict: 'id' },
    );
  if (periodsErr) {
    throw new Error(`Erro ao importar períodos: ${periodsErr.message}`);
  }

  // 3. Costs (5)
  const { error: costsErr } = await supabase
    .from('costs')
    .upsert(
      SEED_COSTS.map((c) => ({
        id: c.id,
        period_id: c.period_id,
        category: c.category,
        description: c.description,
        amount_cents: c.amount_cents,
        created_by: actorId,
      })),
      { onConflict: 'id' },
    );
  if (costsErr) {
    throw new Error(`Erro ao importar custos: ${costsErr.message}`);
  }

  // 4. Readings (80)
  const { error: readingsErr } = await supabase
    .from('readings')
    .upsert(
      SEED_READINGS.map((r) => ({
        id: r.id,
        period_id: r.period_id,
        member_id: r.member_id,
        previous_reading_liters: r.previous_reading_liters,
        current_reading_liters: r.current_reading_liters,
        is_initial_reading: r.is_initial_reading,
        meter_replaced: r.meter_replaced,
        lower_than_previous_confirmed: r.lower_than_previous_confirmed,
        consumption_liters: r.consumption_liters,
        notes: r.notes,
        updated_by: actorId,
      })),
      { onConflict: 'id' },
    );
  if (readingsErr) {
    throw new Error(`Erro ao importar leituras: ${readingsErr.message}`);
  }

  // 5. Ledger Entries (55) — ignore duplicates to preserve idempotency
  const { error: entriesErr } = await supabase
    .from('ledger_entries')
    .upsert(
      SEED_LEDGER_ENTRIES.map((e) => ({
        id: e.id,
        period_id: e.period_id,
        member_id: e.member_id,
        type: e.type,
        direction: e.direction,
        amount_cents: e.amount_cents,
        paid_cents: e.paid_cents,
        due_date: e.due_date,
        status: e.status,
        reason: e.reason,
        created_by: actorId,
      })),
      { onConflict: 'id', ignoreDuplicates: true },
    );
  if (entriesErr) {
    throw new Error(`Erro ao importar lançamentos contábeis: ${entriesErr.message}`);
  }

  // 6. Historical Payments (41) — check existing before inserting for idempotency
  const { data: existingPayments, error: existingPayErr } = await supabase
    .from('ledger_payments')
    .select('entry_id, paid_at, amount_cents');

  if (existingPayErr) {
    throw new Error(`Erro ao consultar pagamentos existentes: ${existingPayErr.message}`);
  }

  const existingKeys = new Set(
    (existingPayments ?? []).map((p) => `${p.entry_id}|${p.paid_at}|${p.amount_cents}`),
  );

  const missingPayments = SEED_LEDGER_PAYMENTS.filter(
    (p) => !existingKeys.has(`${p.entry_id}|${p.paid_at}|${p.amount_cents}`),
  );

  if (missingPayments.length > 0) {
    const { error: payInsertErr } = await supabase.from('ledger_payments').insert(
      missingPayments.map((p) => ({
        entry_id: p.entry_id,
        period_id: p.period_id,
        amount_cents: p.amount_cents,
        paid_at: p.paid_at,
        method: p.method,
        note: p.note,
        recorded_by: actorId,
      })),
    );
    if (payInsertErr) {
      throw new Error(`Erro ao importar pagamentos históricos: ${payInsertErr.message}`);
    }
  }

  console.log('Seed histórico concluído com sucesso (Jul–Nov/2026):');
  console.log(`- Sócios: ${SEED_MEMBERS.length}`);
  console.log(`- Períodos: ${SEED_PERIODS.length}`);
  console.log(`- Custos: ${SEED_COSTS.length}`);
  console.log(`- Leituras: ${SEED_READINGS.length}`);
  console.log(`- Lançamentos contábeis: ${SEED_LEDGER_ENTRIES.length}`);
  console.log(`- Pagamentos históricos inseridos agora: ${missingPayments.length} (total esperado: ${SEED_LEDGER_PAYMENTS.length})`);
}

runSeed().catch((err: unknown) => {
  console.error('Falha no seed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
