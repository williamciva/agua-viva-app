import { calculateRemainingCents, slugifyMemberName } from '@/domain';
import type { AttachmentRecord } from '@/services/attachments';
import { getSupabaseClient, type Database, type MemberType } from '@/services/supabase';

export type MemberRow = Database['public']['Tables']['members']['Row'];
export type ReadingRow = Database['public']['Tables']['readings']['Row'];
export type LedgerEntryRow = Database['public']['Tables']['ledger_entries']['Row'];

export interface MemberListItem {
  readonly member: MemberRow;
  readonly lastReadingLiters: number | null;
  readonly lastConsumptionLiters: number | null;
  readonly lastPeriodId: string | null;
  readonly openBalanceCents: number;
}

export interface MemberDetailData {
  readonly member: MemberRow;
  readonly readings: readonly ReadingRow[];
  readonly attachmentsByReadingId: ReadonlyMap<string, readonly AttachmentRecord[]>;
  readonly ledgerEntries: readonly LedgerEntryRow[];
}

export async function fetchMembersWithSummary(): Promise<readonly MemberListItem[]> {
  const supabase = getSupabaseClient();

  const [membersRes, readingsRes, ledgerRes] = await Promise.all([
    supabase
      .from('members')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    supabase
      .from('readings')
      .select('member_id, period_id, current_reading_liters, consumption_liters')
      .order('period_id', { ascending: false }),
    supabase
      .from('ledger_entries')
      .select('member_id, direction, amount_cents, paid_cents, status'),
  ]);

  if (membersRes.error) {
    throw new Error(`Erro ao carregar sócios: ${membersRes.error.message}`);
  }
  if (readingsRes.error) {
    throw new Error(`Erro ao carregar leituras: ${readingsRes.error.message}`);
  }
  if (ledgerRes.error) {
    throw new Error(`Erro ao carregar contabilidade: ${ledgerRes.error.message}`);
  }

  const latestReadingByMember = new Map<
    string,
    { periodId: string; currentLiters: number; consumptionLiters: number }
  >();
  for (const r of readingsRes.data ?? []) {
    if (!latestReadingByMember.has(r.member_id)) {
      latestReadingByMember.set(r.member_id, {
        periodId: r.period_id,
        currentLiters: r.current_reading_liters,
        consumptionLiters: r.consumption_liters,
      });
    }
  }

  const openBalanceByMember = new Map<string, number>();
  for (const entry of ledgerRes.data ?? []) {
    if (entry.status === 'cancelled' || entry.direction === 'credit') {
      continue;
    }
    const rem = calculateRemainingCents(entry.amount_cents, entry.paid_cents);
    openBalanceByMember.set(
      entry.member_id,
      (openBalanceByMember.get(entry.member_id) ?? 0) + rem,
    );
  }

  return (membersRes.data ?? []).map((member) => {
    const latest = latestReadingByMember.get(member.id);
    return {
      member,
      lastReadingLiters: latest?.currentLiters ?? null,
      lastConsumptionLiters: latest?.consumptionLiters ?? null,
      lastPeriodId: latest?.periodId ?? null,
      openBalanceCents: openBalanceByMember.get(member.id) ?? 0,
    };
  });
}

export async function fetchMemberDetail(memberId: string): Promise<MemberDetailData> {
  const supabase = getSupabaseClient();

  const [memberRes, readingsRes, ledgerRes] = await Promise.all([
    supabase.from('members').select('*').eq('id', memberId).single(),
    supabase
      .from('readings')
      .select('*')
      .eq('member_id', memberId)
      .order('period_id', { ascending: false }),
    supabase
      .from('ledger_entries')
      .select('*')
      .eq('member_id', memberId)
      .order('due_date', { ascending: false })
      .order('created_at', { ascending: false }),
  ]);

  if (memberRes.error) {
    throw new Error(`Erro ao carregar sócio: ${memberRes.error.message}`);
  }
  if (readingsRes.error) {
    throw new Error(`Erro ao carregar leituras do sócio: ${readingsRes.error.message}`);
  }
  if (ledgerRes.error) {
    throw new Error(`Erro ao carregar extrato do sócio: ${ledgerRes.error.message}`);
  }

  const readings = readingsRes.data ?? [];
  const readingIds = readings.map((r) => r.id);
  const attachmentsByReadingId = new Map<string, AttachmentRecord[]>();

  if (readingIds.length > 0) {
    const attRes = await supabase
      .from('attachments')
      .select('*')
      .eq('entity_type', 'reading')
      .in('entity_id', readingIds)
      .order('uploaded_at', { ascending: false });

    if (!attRes.error) {
      for (const att of attRes.data ?? []) {
        const list = attachmentsByReadingId.get(att.entity_id) ?? [];
        list.push(att);
        attachmentsByReadingId.set(att.entity_id, list);
      }
    }
  }

  return {
    member: memberRes.data,
    readings,
    attachmentsByReadingId,
    ledgerEntries: ledgerRes.data ?? [],
  };
}

export interface UpsertMemberInput {
  readonly name: string;
  readonly type: MemberType;
  readonly phone: string | null;
  readonly active: boolean;
  readonly notes: string | null;
}

export async function createMember(input: UpsertMemberInput): Promise<MemberRow> {
  const supabase = getSupabaseClient();
  const id = slugifyMemberName(input.name);
  const cleanPhone = input.phone ? input.phone.replace(/\D/g, '') || null : null;

  const { data, error } = await supabase
    .from('members')
    .insert({
      id,
      name: input.name.trim(),
      type: input.type,
      phone: cleanPhone,
      active: input.active,
      notes: input.notes?.trim() || null,
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(`Erro ao cadastrar sócio: ${error.message}`);
  }

  return data;
}

export async function updateMember(id: string, input: UpsertMemberInput): Promise<MemberRow> {
  const supabase = getSupabaseClient();
  const cleanPhone = input.phone ? input.phone.replace(/\D/g, '') || null : null;

  const { data, error } = await supabase
    .from('members')
    .update({
      name: input.name.trim(),
      type: input.type,
      phone: cleanPhone,
      active: input.active,
      notes: input.notes?.trim() || null,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    throw new Error(`Erro ao atualizar sócio: ${error.message}`);
  }

  return data;
}
