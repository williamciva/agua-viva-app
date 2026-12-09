import { describe, expect, it } from 'vitest';
import {
  calculateAfterPayment,
  calculateDueDate,
  calculateLedgerSummary,
  calculateRemainingCents,
  canMutateLedgerEntryDirectly,
  computeLedgerStatus,
  getCostCategoryLabel,
  getLedgerEntryTypeLabel,
  getLedgerStatusLabel,
  getMemberTypeLabel,
  isLedgerEntryOverdue,
  validateManualEntryReason,
} from './ledger';
import type { LedgerEntrySnapshot } from './types';

describe('ledger domain rules', () => {
  describe('calculateDueDate', () => {
    it('adds default 35 days matching spreadsheet (01/11/2026 -> 06/12/2026)', () => {
      expect(calculateDueDate('2026-11-01')).toBe('2026-12-06');
      expect(calculateDueDate('2026-08-01')).toBe('2026-09-05');
      expect(calculateDueDate('2026-09-01')).toBe('2026-10-06');
      expect(calculateDueDate('2026-10-01')).toBe('2026-11-05');
    });

    it('supports custom positive due days and leap years', () => {
      expect(calculateDueDate('2024-02-28', 1)).toBe('2024-02-29');
      expect(calculateDueDate('2026-12-20', 15)).toBe('2027-01-04');
    });

    it('throws on invalid dates or non-positive dueDays', () => {
      expect(() => calculateDueDate('2026-11-01', 0)).toThrow(RangeError);
      expect(() => calculateDueDate('2026-11-01', -5)).toThrow(RangeError);
      expect(() => calculateDueDate('2026-11-01', 10.5)).toThrow(RangeError);
      expect(() => calculateDueDate('invalid-date')).toThrow(RangeError);
      expect(() => calculateDueDate('2026-02-30')).toThrow(RangeError);
    });
  });

  describe('calculateRemainingCents', () => {
    it('computes remaining balance clamped at zero', () => {
      expect(calculateRemainingCents(5000, 0)).toBe(5000);
      expect(calculateRemainingCents(5000, 2000)).toBe(3000);
      expect(calculateRemainingCents(5000, 5000)).toBe(0);
      expect(calculateRemainingCents(5000, 6000)).toBe(0);
    });

    it('rejects negative or non-integer inputs', () => {
      expect(() => calculateRemainingCents(-1, 0)).toThrow(RangeError);
      expect(() => calculateRemainingCents(100, -1)).toThrow(RangeError);
    });
  });

  describe('computeLedgerStatus and isLedgerEntryOverdue', () => {
    const baseDebit: LedgerEntrySnapshot = {
      direction: 'debit',
      amountCents: 3500,
      paidCents: 0,
      dueDate: '2026-12-06',
      status: 'pending',
    };

    it('returns cancelled when reversed/cancelled', () => {
      const cancelled: LedgerEntrySnapshot = { ...baseDebit, status: 'cancelled' };
      expect(computeLedgerStatus(cancelled, '2026-12-10')).toBe('cancelled');
      expect(isLedgerEntryOverdue(cancelled, '2026-12-10')).toBe(false);
    });

    it('returns paid when paidCents >= amountCents or for credit entries', () => {
      const paid: LedgerEntrySnapshot = { ...baseDebit, paidCents: 3500, status: 'paid' };
      const credit: LedgerEntrySnapshot = {
        ...baseDebit,
        direction: 'credit',
        paidCents: 0,
        status: 'paid',
      };
      expect(computeLedgerStatus(paid, '2026-12-10')).toBe('paid');
      expect(isLedgerEntryOverdue(paid, '2026-12-10')).toBe(false);
      expect(computeLedgerStatus(credit, '2026-12-10')).toBe('paid');
      expect(isLedgerEntryOverdue(credit, '2026-12-10')).toBe(false);
    });

    it('returns partial when 0 < paidCents < amountCents', () => {
      const partial: LedgerEntrySnapshot = { ...baseDebit, paidCents: 1500, status: 'partial' };
      expect(computeLedgerStatus(partial, '2026-12-01')).toBe('partial');
      expect(computeLedgerStatus(partial, '2026-12-10')).toBe('partial');
      expect(isLedgerEntryOverdue(partial, '2026-12-01')).toBe(false);
      expect(isLedgerEntryOverdue(partial, '2026-12-10')).toBe(true);
    });

    it('distinguishes pending vs overdue based on dueDate', () => {
      expect(computeLedgerStatus(baseDebit, '2026-12-05')).toBe('pending');
      expect(computeLedgerStatus(baseDebit, '2026-12-06')).toBe('pending');
      expect(computeLedgerStatus(baseDebit, '2026-12-07')).toBe('overdue');
      expect(isLedgerEntryOverdue(baseDebit, '2026-12-06')).toBe(false);
      expect(isLedgerEntryOverdue(baseDebit, '2026-12-07')).toBe(true);
    });
  });

  describe('immutability and manual reason validation', () => {
    it('blocks direct mutation once any payment is recorded or entry is cancelled', () => {
      expect(canMutateLedgerEntryDirectly({ paidCents: 0, status: 'pending' })).toBe(true);
      expect(canMutateLedgerEntryDirectly({ paidCents: 100, status: 'partial' })).toBe(false);
      expect(canMutateLedgerEntryDirectly({ paidCents: 0, status: 'cancelled' })).toBe(false);
    });

    it('enforces minimum 5-character trimmed justification', () => {
      expect(validateManualEntryReason('   abc ')).toEqual({
        valid: false,
        error: 'A justificativa deve ter pelo menos 5 caracteres.',
      });
      expect(validateManualEntryReason('Taxa de religação')).toEqual({
        valid: true,
        error: null,
      });
    });
  });

  describe('calculateAfterPayment', () => {
    const debit: LedgerEntrySnapshot = {
      direction: 'debit',
      amountCents: 4000,
      paidCents: 1000,
      dueDate: '2026-12-06',
      status: 'partial',
    };

    it('computes partial and full settlement states', () => {
      expect(calculateAfterPayment(debit, 1500)).toEqual({
        newPaidCents: 2500,
        remainingCents: 1500,
        nextStatus: 'partial',
      });

      expect(calculateAfterPayment(debit, 3000)).toEqual({
        newPaidCents: 4000,
        remainingCents: 0,
        nextStatus: 'paid',
      });
    });

    it('rejects invalid payment amounts or ineligible entries', () => {
      expect(() => calculateAfterPayment(debit, 0)).toThrow(RangeError);
      expect(() => calculateAfterPayment(debit, 3001)).toThrow(RangeError);
      expect(() => calculateAfterPayment({ ...debit, status: 'cancelled' }, 500)).toThrow(
        RangeError,
      );
      expect(() => calculateAfterPayment({ ...debit, direction: 'credit' }, 500)).toThrow(
        RangeError,
      );
    });
  });

  describe('calculateLedgerSummary', () => {
    it('aggregates billed, paid, open, overdue and collection rate ignoring cancelled/credits', () => {
      const summary = calculateLedgerSummary(
        [
          {
            direction: 'debit',
            amountCents: 2000,
            paidCents: 2000,
            dueDate: '2026-12-06',
            status: 'paid',
          },
          {
            direction: 'debit',
            amountCents: 3000,
            paidCents: 1000,
            dueDate: '2026-12-06',
            status: 'partial',
          },
          {
            direction: 'debit',
            amountCents: 5000,
            paidCents: 0,
            dueDate: '2026-12-20',
            status: 'pending',
          },
          {
            direction: 'debit',
            amountCents: 9999,
            paidCents: 0,
            dueDate: '2026-11-01',
            status: 'cancelled',
          },
          {
            direction: 'credit',
            amountCents: 1000,
            paidCents: 1000,
            dueDate: '2026-12-06',
            status: 'paid',
          },
        ],
        '2026-12-10',
      );

      expect(summary).toEqual({
        totalBilledCents: 10000,
        totalPaidCents: 3000,
        totalOpenCents: 7000,
        totalOverdueCents: 2000,
        collectionRatePercent: 30,
      });
    });

    it('returns 100% collection rate when there are no billable debits', () => {
      expect(calculateLedgerSummary([], '2026-12-10')).toEqual({
        totalBilledCents: 0,
        totalPaidCents: 0,
        totalOpenCents: 0,
        totalOverdueCents: 0,
        collectionRatePercent: 100,
      });
    });
  });

  describe('pt-BR label helpers', () => {
    it('maps all enum values to pt-BR labels', () => {
      expect(getLedgerEntryTypeLabel('rateio')).toBe('Rateio');
      expect(getLedgerEntryTypeLabel('manual_debit')).toBe('Débito manual');
      expect(getLedgerEntryTypeLabel('manual_credit')).toBe('Crédito manual');
      expect(getLedgerEntryTypeLabel('adjustment')).toBe('Ajuste');
      expect(getLedgerEntryTypeLabel('reversal')).toBe('Estorno');

      expect(getLedgerStatusLabel('paid')).toBe('Pago');
      expect(getLedgerStatusLabel('partial')).toBe('Parcial');
      expect(getLedgerStatusLabel('overdue')).toBe('Vencido');
      expect(getLedgerStatusLabel('pending')).toBe('Em aberto');
      expect(getLedgerStatusLabel('cancelled')).toBe('Estornado');

      expect(getCostCategoryLabel('electricity')).toBe('Eletricidade');
      expect(getCostCategoryLabel('maintenance')).toBe('Manutenção');
      expect(getCostCategoryLabel('operational')).toBe('Operacional');
      expect(getCostCategoryLabel('other')).toBe('Outros');

      expect(getMemberTypeLabel('residential')).toBe('Residencial');
      expect(getMemberTypeLabel('community')).toBe('Comunitária');
    });
  });
});
