import {
  calculateApportionment,
  computeLedgerStatus,
  exportLedgerCsv,
  exportReadingsApportionmentCsv,
  formatPeriodLabel,
  getLedgerEntryTypeLabel,
} from '@/domain';
import { getSupabaseClient, type Database } from '@/services/supabase';

export type AppSettingsRow = Database['public']['Tables']['app_settings']['Row'];
export type PeriodSummary = Pick<
  Database['public']['Tables']['periods']['Row'],
  'id' | 'label' | 'total_cost_cents' | 'total_consumption_liters'
>;

export async function fetchSettingsAndPeriods(): Promise<{
  readonly settings: AppSettingsRow | null;
  readonly periods: readonly PeriodSummary[];
}> {
  const supabase = getSupabaseClient();
  const [settingsRes, periodsRes] = await Promise.all([
    supabase.from('app_settings').select('*').eq('id', 'app').maybeSingle(),
    supabase
      .from('periods')
      .select('id, label, total_cost_cents, total_consumption_liters')
      .order('id', { ascending: false }),
  ]);

  if (settingsRes.error) {
    throw new Error(`Erro ao carregar configurações: ${settingsRes.error.message}`);
  }
  if (periodsRes.error) {
    throw new Error(`Erro ao carregar períodos: ${periodsRes.error.message}`);
  }

  return {
    settings: settingsRes.data,
    periods: periodsRes.data ?? [],
  };
}

export async function updateAppSettings(params: {
  readonly associationName: string;
  readonly defaultDueDays: number;
  readonly pixKey: string | null;
  readonly pixReceiverName: string | null;
  readonly updatedBy: string;
}): Promise<AppSettingsRow> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('app_settings')
    .update({
      association_name: params.associationName.trim(),
      default_due_days: params.defaultDueDays,
      pix_key: params.pixKey?.trim() || null,
      pix_receiver_name: params.pixReceiverName?.trim() || null,
      updated_by: params.updatedBy,
    })
    .eq('id', 'app')
    .select('*')
    .single();

  if (error) {
    throw new Error(`Erro ao salvar configurações: ${error.message}`);
  }
  return data;
}

export async function buildPeriodReadingsCsv(periodId: string): Promise<string> {
  const supabase = getSupabaseClient();
  const [periodRes, membersRes, readingsRes, costsRes] = await Promise.all([
    supabase.from('periods').select('*').eq('id', periodId).single(),
    supabase.from('members').select('id, name, type').order('sort_order', { ascending: true }),
    supabase.from('readings').select('*').eq('period_id', periodId),
    supabase.from('costs').select('amount_cents').eq('period_id', periodId),
  ]);

  if (periodRes.error) throw new Error(periodRes.error.message);
  if (membersRes.error) throw new Error(membersRes.error.message);
  if (readingsRes.error) throw new Error(readingsRes.error.message);
  if (costsRes.error) throw new Error(costsRes.error.message);

  const memberMap = new Map((membersRes.data ?? []).map((m) => [m.id, m]));
  const totalCostCents = (costsRes.data ?? []).reduce((acc, c) => acc + c.amount_cents, 0);
  const readings = readingsRes.data ?? [];
  const apportionment = calculateApportionment(
    totalCostCents,
    readings.map((r) => ({ memberId: r.member_id, consumptionLiters: r.consumption_liters })),
  );
  const chargeByMember = new Map(apportionment.items.map((i) => [i.memberId, i.chargeCents]));

  return exportReadingsApportionmentCsv(
    readings.map((r) => {
      const member = memberMap.get(r.member_id);
      return {
        memberName: member?.name ?? r.member_id,
        memberType: member?.type ?? 'residential',
        previousReadingLiters: r.previous_reading_liters,
        currentReadingLiters: r.current_reading_liters,
        meterReplaced: r.meter_replaced,
        consumptionLiters: r.consumption_liters,
        ratePerM3Reais: apportionment.rate.ratePerM3Reais,
        chargeCents:
          periodRes.data.kind === 'baseline' ? 0 : (chargeByMember.get(r.member_id) ?? 0),
      };
    }),
  );
}

export async function buildPeriodLedgerCsv(periodId: string): Promise<string> {
  const supabase = getSupabaseClient();
  const todayIso = new Date().toISOString().slice(0, 10);

  const [entriesRes, membersRes, paymentsRes] = await Promise.all([
    supabase
      .from('ledger_entries')
      .select('*')
      .eq('period_id', periodId)
      .order('created_at', { ascending: true }),
    supabase.from('members').select('id, name'),
    supabase
      .from('ledger_payments')
      .select('entry_id, paid_at')
      .eq('period_id', periodId)
      .order('paid_at', { ascending: false }),
  ]);

  if (entriesRes.error) throw new Error(entriesRes.error.message);
  if (membersRes.error) throw new Error(membersRes.error.message);
  if (paymentsRes.error) throw new Error(paymentsRes.error.message);

  const memberMap = new Map((membersRes.data ?? []).map((m) => [m.id, m.name]));
  const lastPaidByEntry = new Map<string, string>();
  for (const p of paymentsRes.data ?? []) {
    if (!lastPaidByEntry.has(p.entry_id)) {
      lastPaidByEntry.set(p.entry_id, p.paid_at);
    }
  }

  const label = formatPeriodLabel(periodId);
  return exportLedgerCsv(
    (entriesRes.data ?? []).map((entry) => ({
      periodLabel: label,
      memberName: memberMap.get(entry.member_id) ?? entry.member_id,
      type: entry.type,
      description: entry.reason ?? getLedgerEntryTypeLabel(entry.type),
      amountCents: entry.amount_cents,
      paidCents: entry.paid_cents,
      dueDate: entry.due_date,
      status: computeLedgerStatus(
        {
          direction: entry.direction,
          amountCents: entry.amount_cents,
          paidCents: entry.paid_cents,
          dueDate: entry.due_date,
          status: entry.status,
        },
        todayIso,
      ),
      lastPaidAt: lastPaidByEntry.get(entry.id) ?? null,
    })),
  );
}
