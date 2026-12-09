import { validateManualEntryReason } from '@/domain';
import { attachmentStorage, type AttachmentRecord } from '@/services/attachments';
import {
  getSupabaseClient,
  type Database,
  type LedgerDirection,
  type LedgerEntryType,
  type PaymentMethod,
} from '@/services/supabase';

export type PeriodRow = Database['public']['Tables']['periods']['Row'];
export type MemberRow = Database['public']['Tables']['members']['Row'];
export type CostRow = Database['public']['Tables']['costs']['Row'];
export type ReadingRow = Database['public']['Tables']['readings']['Row'];
export type LedgerEntryRow = Database['public']['Tables']['ledger_entries']['Row'];
export type LedgerPaymentRow = Database['public']['Tables']['ledger_payments']['Row'];
export type AppSettingsRow = Database['public']['Tables']['app_settings']['Row'];

export interface LedgerWorkspaceData {
  readonly periods: readonly PeriodRow[];
  readonly members: readonly MemberRow[];
  readonly entries: readonly LedgerEntryRow[];
  readonly paymentsByEntryId: ReadonlyMap<string, readonly LedgerPaymentRow[]>;
  readonly attachmentsByPaymentId: ReadonlyMap<string, readonly AttachmentRecord[]>;
  readonly readingsByPeriodMember: ReadonlyMap<string, ReadingRow>;
  readonly costsByPeriod: ReadonlyMap<string, readonly CostRow[]>;
  readonly settings: AppSettingsRow | null;
}

export async function fetchLedgerWorkspace(): Promise<LedgerWorkspaceData> {
  const supabase = getSupabaseClient();

  const [
    periodsRes,
    membersRes,
    entriesRes,
    paymentsRes,
    attachmentsRes,
    readingsRes,
    costsRes,
    settingsRes,
  ] = await Promise.all([
    supabase.from('periods').select('*').order('id', { ascending: false }),
    supabase
      .from('members')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    supabase
      .from('ledger_entries')
      .select('*')
      .order('period_id', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('ledger_payments')
      .select('*')
      .order('paid_at', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('attachments')
      .select('*')
      .eq('entity_type', 'payment')
      .order('uploaded_at', { ascending: false }),
    supabase.from('readings').select('*'),
    supabase.from('costs').select('*'),
    supabase.from('app_settings').select('*').eq('id', 'app').maybeSingle(),
  ]);

  if (periodsRes.error) throw new Error(`Erro ao carregar períodos: ${periodsRes.error.message}`);
  if (membersRes.error) throw new Error(`Erro ao carregar sócios: ${membersRes.error.message}`);
  if (entriesRes.error) throw new Error(`Erro ao carregar lançamentos: ${entriesRes.error.message}`);
  if (paymentsRes.error) throw new Error(`Erro ao carregar pagamentos: ${paymentsRes.error.message}`);
  if (readingsRes.error) throw new Error(`Erro ao carregar leituras: ${readingsRes.error.message}`);
  if (costsRes.error) throw new Error(`Erro ao carregar custos: ${costsRes.error.message}`);

  const paymentsByEntryId = new Map<string, LedgerPaymentRow[]>();
  for (const pay of paymentsRes.data ?? []) {
    const list = paymentsByEntryId.get(pay.entry_id) ?? [];
    list.push(pay);
    paymentsByEntryId.set(pay.entry_id, list);
  }

  const attachmentsByPaymentId = new Map<string, AttachmentRecord[]>();
  for (const att of attachmentsRes.data ?? []) {
    const list = attachmentsByPaymentId.get(att.entity_id) ?? [];
    list.push(att);
    attachmentsByPaymentId.set(att.entity_id, list);
  }

  const readingsByPeriodMember = new Map<string, ReadingRow>();
  for (const r of readingsRes.data ?? []) {
    readingsByPeriodMember.set(`${r.period_id}_${r.member_id}`, r);
  }

  const costsByPeriod = new Map<string, CostRow[]>();
  for (const c of costsRes.data ?? []) {
    const list = costsByPeriod.get(c.period_id) ?? [];
    list.push(c);
    costsByPeriod.set(c.period_id, list);
  }

  return {
    periods: periodsRes.data ?? [],
    members: membersRes.data ?? [],
    entries: entriesRes.data ?? [],
    paymentsByEntryId,
    attachmentsByPaymentId,
    readingsByPeriodMember,
    costsByPeriod,
    settings: settingsRes.data ?? null,
  };
}

export async function recordLedgerPaymentWithOptionalReceipt(params: {
  readonly entryId: string;
  readonly periodId: string;
  readonly amountCents: number;
  readonly paidAt: string;
  readonly method: PaymentMethod | null;
  readonly note: string | null;
  readonly receiptFile: File | null;
  readonly uploadedBy: string;
}): Promise<string> {
  const supabase = getSupabaseClient();

  const { data: paymentId, error } = await supabase.rpc('record_ledger_payment', {
    p_entry_id: params.entryId,
    p_amount_cents: params.amountCents,
    p_paid_at: params.paidAt,
    p_method: params.method,
    p_note: params.note?.trim() || null,
  });

  if (error || !paymentId) {
    throw new Error(error?.message ?? 'Erro ao registrar pagamento.');
  }

  if (params.receiptFile !== null) {
    await attachmentStorage.upload({
      file: params.receiptFile,
      periodId: params.periodId,
      entityType: 'payment',
      entityId: paymentId,
      role: 'payment_receipt',
      uploadedBy: params.uploadedBy,
      caption: 'Comprovante de pagamento',
    });
  }

  return paymentId;
}

export async function createManualLedgerEntry(params: {
  readonly periodId: string;
  readonly memberId: string;
  readonly type: Exclude<LedgerEntryType, 'rateio' | 'reversal'>;
  readonly direction: LedgerDirection;
  readonly amountCents: number;
  readonly dueDate: string;
  readonly reason: string;
  readonly createdBy: string;
}): Promise<LedgerEntryRow> {
  const reasonCheck = validateManualEntryReason(params.reason);
  if (!reasonCheck.valid) {
    throw new Error(reasonCheck.error ?? 'Justificativa inválida.');
  }

  const supabase = getSupabaseClient();
  const id = `${params.type}_${params.periodId}_${crypto.randomUUID().slice(0, 8)}`;

  const { data, error } = await supabase
    .from('ledger_entries')
    .insert({
      id,
      period_id: params.periodId,
      member_id: params.memberId,
      type: params.type,
      direction: params.direction,
      amount_cents: params.amountCents,
      paid_cents: params.direction === 'credit' ? params.amountCents : 0,
      due_date: params.dueDate,
      status: params.direction === 'credit' ? 'paid' : 'pending',
      reason: params.reason.trim(),
      created_by: params.createdBy,
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(`Erro ao criar lançamento manual: ${error.message}`);
  }
  return data;
}

export async function cancelLedgerEntryRpc(params: {
  readonly entryId: string;
  readonly reason: string;
}): Promise<void> {
  const check = validateManualEntryReason(params.reason);
  if (!check.valid) {
    throw new Error(check.error ?? 'Justificativa inválida.');
  }

  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('cancel_ledger_entry', {
    p_entry_id: params.entryId,
    p_reason: params.reason.trim(),
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function reverseLedgerEntryRpc(params: {
  readonly entryId: string;
  readonly reason: string;
  readonly reopenCharge: boolean;
}): Promise<string> {
  const check = validateManualEntryReason(params.reason);
  if (!check.valid) {
    throw new Error(check.error ?? 'Justificativa inválida.');
  }

  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('reverse_ledger_entry', {
    p_entry_id: params.entryId,
    p_reason: params.reason.trim(),
    p_reopen_charge: params.reopenCharge,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Erro ao estornar lançamento.');
  }
  return data;
}

export async function closePeriodAccountingRpc(periodId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('close_period_accounting', {
    p_period_id: periodId,
  });
  if (error) {
    throw new Error(error.message);
  }
}

export async function unlockPeriodAccountingRpc(params: {
  readonly periodId: string;
  readonly reason: string;
}): Promise<void> {
  const check = validateManualEntryReason(params.reason);
  if (!check.valid) {
    throw new Error(check.error ?? 'Justificativa obrigatória.');
  }
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('unlock_period_accounting', {
    p_period_id: params.periodId,
    p_reason: params.reason.trim(),
  });
  if (error) {
    throw new Error(error.message);
  }
}
