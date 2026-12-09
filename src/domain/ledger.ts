import type {
  ComputedLedgerStatus,
  CostCategory,
  LedgerEntrySnapshot,
  LedgerEntryType,
  LedgerSummary,
  MemberType,
} from './types';

export const DEFAULT_DUE_DAYS = 35;
export const MIN_MANUAL_REASON_LENGTH = 5;

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseIsoDateUtc(isoDate: string): Date {
  const match = ISO_DATE_REGEX.exec(isoDate.trim());
  if (match === null) {
    throw new RangeError(`Invalid ISO date "${isoDate}". Expected YYYY-MM-DD.`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new RangeError(`Invalid calendar date "${isoDate}".`);
  }

  return date;
}

function formatUtcDateIso(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function calculateDueDate(
  referenceDateIso: string,
  dueDays: number = DEFAULT_DUE_DAYS,
): string {
  if (!Number.isSafeInteger(dueDays) || dueDays <= 0) {
    throw new RangeError('dueDays must be a positive integer.');
  }
  const date = parseIsoDateUtc(referenceDateIso);
  date.setUTCDate(date.getUTCDate() + dueDays);
  return formatUtcDateIso(date);
}

export function calculateRemainingCents(amountCents: number, paidCents: number): number {
  if (!Number.isSafeInteger(amountCents) || amountCents < 0) {
    throw new RangeError('amountCents must be a non-negative integer.');
  }
  if (!Number.isSafeInteger(paidCents) || paidCents < 0) {
    throw new RangeError('paidCents must be a non-negative integer.');
  }
  return Math.max(0, amountCents - paidCents);
}

export function isLedgerEntryOverdue(
  entry: LedgerEntrySnapshot,
  todayIso: string,
): boolean {
  parseIsoDateUtc(entry.dueDate);
  parseIsoDateUtc(todayIso);

  if (entry.status === 'cancelled' || entry.direction === 'credit') {
    return false;
  }

  return entry.paidCents < entry.amountCents && todayIso > entry.dueDate;
}

/**
 * Computes the effective accounting status following SPEC section 5.6:
 * 1. `cancelled` if reversed/cancelled
 * 2. `paid` if `paidCents >= amountCents` (or applied credit)
 * 3. `partial` if `0 < paidCents < amountCents`
 * 4. `overdue` if `paidCents < amountCents` and `todayIso > dueDate`
 * 5. `pending` otherwise
 */
export function computeLedgerStatus(
  entry: LedgerEntrySnapshot,
  todayIso: string,
): ComputedLedgerStatus {
  parseIsoDateUtc(entry.dueDate);
  parseIsoDateUtc(todayIso);

  if (entry.status === 'cancelled') {
    return 'cancelled';
  }

  if (entry.paidCents >= entry.amountCents || entry.direction === 'credit') {
    return 'paid';
  }

  if (entry.paidCents > 0) {
    return 'partial';
  }

  if (todayIso > entry.dueDate) {
    return 'overdue';
  }

  return 'pending';
}

export function canMutateLedgerEntryDirectly(
  entry: Pick<LedgerEntrySnapshot, 'paidCents' | 'status'>,
): boolean {
  return entry.paidCents === 0 && entry.status !== 'cancelled';
}

export function validateManualEntryReason(reason: string): {
  readonly valid: boolean;
  readonly error: string | null;
} {
  const trimmed = reason.trim();
  if (trimmed.length < MIN_MANUAL_REASON_LENGTH) {
    return {
      valid: false,
      error: `A justificativa deve ter pelo menos ${MIN_MANUAL_REASON_LENGTH} caracteres.`,
    };
  }
  return { valid: true, error: null };
}

export function calculateAfterPayment(
  entry: LedgerEntrySnapshot,
  paymentAmountCents: number,
): {
  readonly newPaidCents: number;
  readonly remainingCents: number;
  readonly nextStatus: 'partial' | 'paid';
} {
  if (!Number.isSafeInteger(paymentAmountCents) || paymentAmountCents <= 0) {
    throw new RangeError('paymentAmountCents must be a positive integer.');
  }

  if (entry.status === 'cancelled') {
    throw new RangeError('Cannot record payment for a cancelled ledger entry.');
  }

  if (entry.direction === 'credit') {
    throw new RangeError('Cannot record payment for a credit ledger entry.');
  }

  const newPaidCents = entry.paidCents + paymentAmountCents;
  if (newPaidCents > entry.amountCents) {
    throw new RangeError('Payment exceeds remaining balance for this ledger entry.');
  }

  const remainingCents = entry.amountCents - newPaidCents;
  return {
    newPaidCents,
    remainingCents,
    nextStatus: remainingCents === 0 ? 'paid' : 'partial',
  };
}

export function calculateLedgerSummary(
  entries: readonly LedgerEntrySnapshot[],
  todayIso: string,
): LedgerSummary {
  parseIsoDateUtc(todayIso);

  let totalBilledCents = 0;
  let totalPaidCents = 0;
  let totalOpenCents = 0;
  let totalOverdueCents = 0;

  for (const entry of entries) {
    if (entry.status === 'cancelled' || entry.direction === 'credit') {
      continue;
    }

    const remainingCents = calculateRemainingCents(entry.amountCents, entry.paidCents);
    totalBilledCents += entry.amountCents;
    totalPaidCents += Math.min(entry.paidCents, entry.amountCents);
    totalOpenCents += remainingCents;

    if (isLedgerEntryOverdue(entry, todayIso)) {
      totalOverdueCents += remainingCents;
    }
  }

  const collectionRatePercent =
    totalBilledCents === 0 ? 100 : (totalPaidCents / totalBilledCents) * 100;

  return {
    totalBilledCents,
    totalPaidCents,
    totalOpenCents,
    totalOverdueCents,
    collectionRatePercent,
  };
}

export function getLedgerEntryTypeLabel(type: LedgerEntryType): string {
  switch (type) {
    case 'rateio':
      return 'Rateio';
    case 'manual_debit':
      return 'Débito manual';
    case 'manual_credit':
      return 'Crédito manual';
    case 'adjustment':
      return 'Ajuste';
    case 'reversal':
      return 'Estorno';
  }
}

export function getLedgerStatusLabel(status: ComputedLedgerStatus): string {
  switch (status) {
    case 'paid':
      return 'Pago';
    case 'partial':
      return 'Parcial';
    case 'overdue':
      return 'Vencido';
    case 'pending':
      return 'Em aberto';
    case 'cancelled':
      return 'Estornado';
  }
}

export function getCostCategoryLabel(category: CostCategory): string {
  switch (category) {
    case 'electricity':
      return 'Eletricidade';
    case 'maintenance':
      return 'Manutenção';
    case 'operational':
      return 'Operacional';
    case 'other':
      return 'Outros';
  }
}

export function getMemberTypeLabel(type: MemberType): string {
  switch (type) {
    case 'residential':
      return 'Residencial';
    case 'community':
      return 'Comunitária';
  }
}
