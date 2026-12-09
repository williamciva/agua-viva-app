import { getSupabaseClient, type Database } from '@/services/supabase';

export type DashboardPeriodRow = Database['public']['Tables']['periods']['Row'];
export type DashboardMemberRow = Pick<
  Database['public']['Tables']['members']['Row'],
  'id' | 'name' | 'type' | 'active'
>;
export type DashboardCostRow = Pick<
  Database['public']['Tables']['costs']['Row'],
  'id' | 'period_id' | 'category' | 'amount_cents'
>;
export type DashboardReadingRow = Pick<
  Database['public']['Tables']['readings']['Row'],
  'period_id' | 'member_id' | 'consumption_liters'
>;
export type DashboardLedgerRow = Pick<
  Database['public']['Tables']['ledger_entries']['Row'],
  'id' | 'period_id' | 'member_id' | 'type' | 'direction' | 'amount_cents' | 'paid_cents' | 'due_date' | 'status'
>;

export interface DashboardData {
  readonly periods: readonly DashboardPeriodRow[];
  readonly members: readonly DashboardMemberRow[];
  readonly costs: readonly DashboardCostRow[];
  readonly readings: readonly DashboardReadingRow[];
  readonly ledgerEntries: readonly DashboardLedgerRow[];
}

export async function fetchDashboardData(): Promise<DashboardData> {
  const supabase = getSupabaseClient();

  const [periodsRes, membersRes, costsRes, readingsRes, ledgerRes] = await Promise.all([
    supabase.from('periods').select('*').order('id', { ascending: true }),
    supabase
      .from('members')
      .select('id, name, type, active')
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    supabase.from('costs').select('id, period_id, category, amount_cents'),
    supabase.from('readings').select('period_id, member_id, consumption_liters'),
    supabase
      .from('ledger_entries')
      .select('id, period_id, member_id, type, direction, amount_cents, paid_cents, due_date, status'),
  ]);

  if (periodsRes.error) throw new Error(`Erro ao carregar períodos: ${periodsRes.error.message}`);
  if (membersRes.error) throw new Error(`Erro ao carregar sócios: ${membersRes.error.message}`);
  if (costsRes.error) throw new Error(`Erro ao carregar custos: ${costsRes.error.message}`);
  if (readingsRes.error) throw new Error(`Erro ao carregar leituras: ${readingsRes.error.message}`);
  if (ledgerRes.error) throw new Error(`Erro ao carregar contabilidade: ${ledgerRes.error.message}`);

  return {
    periods: periodsRes.data ?? [],
    members: membersRes.data ?? [],
    costs: costsRes.data ?? [],
    readings: readingsRes.data ?? [],
    ledgerEntries: ledgerRes.data ?? [],
  };
}
