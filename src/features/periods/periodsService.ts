import { buildReadingId, calculateDueDate, formatPeriodLabel } from '@/domain';
import type { AttachmentRecord } from '@/services/attachments';
import {
  getSupabaseClient,
  type CostCategory,
  type Database,
  type PeriodKind,
} from '@/services/supabase';

export type PeriodRow = Database['public']['Tables']['periods']['Row'];
export type CostRow = Database['public']['Tables']['costs']['Row'];
export type ReadingRow = Database['public']['Tables']['readings']['Row'];
export type MemberRow = Database['public']['Tables']['members']['Row'];

export interface PeriodDetailData {
  readonly period: PeriodRow;
  readonly members: readonly MemberRow[];
  readonly costs: readonly CostRow[];
  readonly readings: readonly ReadingRow[];
  readonly previousReadingByMember: ReadonlyMap<string, number>;
  readonly historicalConsumptionsByMember: ReadonlyMap<string, readonly number[]>;
  readonly costAttachmentsById: ReadonlyMap<string, readonly AttachmentRecord[]>;
  readonly readingAttachmentsById: ReadonlyMap<string, readonly AttachmentRecord[]>;
}

export async function fetchPeriods(): Promise<readonly PeriodRow[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('periods')
    .select('*')
    .order('id', { ascending: false });

  if (error) {
    throw new Error(`Erro ao carregar períodos: ${error.message}`);
  }
  return data ?? [];
}

export async function fetchDefaultDueDays(): Promise<number> {
  const supabase = getSupabaseClient();
  const { data } = await supabase
    .from('app_settings')
    .select('default_due_days')
    .eq('id', 'app')
    .maybeSingle();

  return data?.default_due_days ?? 35;
}

export async function createPeriod(params: {
  readonly periodId: string;
  readonly kind: PeriodKind;
  readonly dueDate?: string;
  readonly notes?: string | null;
}): Promise<PeriodRow> {
  const supabase = getSupabaseClient();
  const referenceDate = `${params.periodId}-01`;
  const dueDays = await fetchDefaultDueDays();
  const dueDate = params.dueDate?.trim() || calculateDueDate(referenceDate, dueDays);

  const { data, error } = await supabase
    .from('periods')
    .insert({
      id: params.periodId,
      label: formatPeriodLabel(params.periodId),
      reference_date: referenceDate,
      due_date: dueDate,
      kind: params.kind,
      status: 'open',
      readings_locked: false,
      accounting_locked: false,
      notes: params.notes?.trim() || null,
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(`Erro ao criar período: ${error.message}`);
  }
  return data;
}

export async function fetchPeriodDetail(periodId: string): Promise<PeriodDetailData> {
  const supabase = getSupabaseClient();

  const [periodRes, membersRes, costsRes, readingsRes, priorReadingsRes, attachmentsRes] =
    await Promise.all([
      supabase.from('periods').select('*').eq('id', periodId).single(),
      supabase
        .from('members')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true }),
      supabase
        .from('costs')
        .select('*')
        .eq('period_id', periodId)
        .order('created_at', { ascending: true }),
      supabase.from('readings').select('*').eq('period_id', periodId),
      supabase
        .from('readings')
        .select('member_id, period_id, current_reading_liters, consumption_liters, is_initial_reading')
        .lt('period_id', periodId)
        .order('period_id', { ascending: true }),
      supabase
        .from('attachments')
        .select('*')
        .eq('period_id', periodId)
        .in('entity_type', ['cost', 'reading'])
        .order('uploaded_at', { ascending: false }),
    ]);

  if (periodRes.error) {
    throw new Error(`Erro ao carregar período: ${periodRes.error.message}`);
  }
  if (membersRes.error) {
    throw new Error(`Erro ao carregar sócios: ${membersRes.error.message}`);
  }
  if (costsRes.error) {
    throw new Error(`Erro ao carregar custos: ${costsRes.error.message}`);
  }
  if (readingsRes.error) {
    throw new Error(`Erro ao carregar leituras: ${readingsRes.error.message}`);
  }
  if (priorReadingsRes.error) {
    throw new Error(`Erro ao carregar histórico de leituras: ${priorReadingsRes.error.message}`);
  }

  const previousReadingByMember = new Map<string, number>();
  const historicalConsumptionsByMember = new Map<string, number[]>();

  for (const r of priorReadingsRes.data ?? []) {
    previousReadingByMember.set(r.member_id, r.current_reading_liters);
    if (!r.is_initial_reading) {
      const list = historicalConsumptionsByMember.get(r.member_id) ?? [];
      list.push(r.consumption_liters);
      historicalConsumptionsByMember.set(r.member_id, list);
    }
  }

  const costAttachmentsById = new Map<string, AttachmentRecord[]>();
  const readingAttachmentsById = new Map<string, AttachmentRecord[]>();

  for (const att of attachmentsRes.data ?? []) {
    if (att.entity_type === 'cost') {
      const list = costAttachmentsById.get(att.entity_id) ?? [];
      list.push(att);
      costAttachmentsById.set(att.entity_id, list);
    } else if (att.entity_type === 'reading') {
      const list = readingAttachmentsById.get(att.entity_id) ?? [];
      list.push(att);
      readingAttachmentsById.set(att.entity_id, list);
    }
  }

  return {
    period: periodRes.data,
    members: membersRes.data ?? [],
    costs: costsRes.data ?? [],
    readings: readingsRes.data ?? [],
    previousReadingByMember,
    historicalConsumptionsByMember,
    costAttachmentsById,
    readingAttachmentsById,
  };
}

export async function createCost(params: {
  readonly periodId: string;
  readonly category: CostCategory;
  readonly description: string;
  readonly amountCents: number;
  readonly createdBy: string;
}): Promise<CostRow> {
  const supabase = getSupabaseClient();
  const id = `${params.periodId}_${params.category}_${crypto.randomUUID().slice(0, 8)}`;

  const { data, error } = await supabase
    .from('costs')
    .insert({
      id,
      period_id: params.periodId,
      category: params.category,
      description: params.description.trim(),
      amount_cents: params.amountCents,
      created_by: params.createdBy,
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(`Erro ao adicionar custo: ${error.message}`);
  }
  return data;
}

export async function deleteCost(costId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('costs').delete().eq('id', costId);
  if (error) {
    throw new Error(`Erro ao remover custo: ${error.message}`);
  }
}

export async function saveReading(params: {
  readonly periodId: string;
  readonly memberId: string;
  readonly previousReadingLiters: number;
  readonly currentReadingLiters: number;
  readonly isInitialReading: boolean;
  readonly meterReplaced: boolean;
  readonly lowerThanPreviousConfirmed: boolean;
  readonly previousMeterFinalLiters: number | null;
  readonly newMeterInitialLiters: number | null;
  readonly consumptionLiters: number;
  readonly notes: string | null;
  readonly updatedBy: string;
}): Promise<ReadingRow> {
  const supabase = getSupabaseClient();
  const id = buildReadingId(params.periodId, params.memberId);

  const { data, error } = await supabase
    .from('readings')
    .upsert(
      {
        id,
        period_id: params.periodId,
        member_id: params.memberId,
        previous_reading_liters: params.previousReadingLiters,
        current_reading_liters: params.currentReadingLiters,
        is_initial_reading: params.isInitialReading,
        meter_replaced: params.meterReplaced,
        lower_than_previous_confirmed: params.lowerThanPreviousConfirmed,
        previous_meter_final_liters: params.previousMeterFinalLiters,
        new_meter_initial_liters: params.newMeterInitialLiters,
        consumption_liters: params.consumptionLiters,
        notes: params.notes?.trim() || null,
        updated_by: params.updatedBy,
      },
      { onConflict: 'id' },
    )
    .select('*')
    .single();

  if (error) {
    throw new Error(`Erro ao salvar leitura: ${error.message}`);
  }
  return data;
}

export async function closePeriodReadingsRpc(params: {
  readonly periodId: string;
  readonly totalCostCents: number;
  readonly totalConsumptionLiters: number;
  readonly ratePerM3Cents: number;
  readonly charges: readonly { readonly member_id: string; readonly charge_cents: number }[];
}): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('close_period_readings', {
    p_period_id: params.periodId,
    p_total_cost_cents: params.totalCostCents,
    p_total_consumption_liters: params.totalConsumptionLiters,
    p_rate_per_m3_cents: params.ratePerM3Cents,
    p_charges: params.charges.map((c) => ({
      member_id: c.member_id,
      charge_cents: c.charge_cents,
    })),
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function unlockPeriodReadingsRpc(params: {
  readonly periodId: string;
  readonly reason: string;
}): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('unlock_period_readings', {
    p_period_id: params.periodId,
    p_reason: params.reason.trim(),
  });

  if (error) {
    throw new Error(error.message);
  }
}
