export type MemberType = 'residential' | 'community';

export type PeriodKind = 'baseline' | 'regular';

export type PeriodStatus = 'open' | 'readings_closed' | 'closed';

export type CostCategory = 'electricity' | 'maintenance' | 'operational' | 'other';

export type LedgerEntryType =
  | 'rateio'
  | 'manual_debit'
  | 'manual_credit'
  | 'adjustment'
  | 'reversal';

export type LedgerDirection = 'debit' | 'credit';

export type PersistedLedgerStatus = 'pending' | 'partial' | 'paid' | 'cancelled';

export type ComputedLedgerStatus = PersistedLedgerStatus | 'overdue';

export type PaymentMethod = 'pix' | 'cash' | 'transfer' | 'other';

export interface ReadingCalculationInput {
  readonly previousReadingLiters: number;
  readonly currentReadingLiters: number;
  readonly isInitialReading?: boolean;
  readonly meterReplaced?: boolean;
  readonly previousMeterFinalLiters?: number | null;
  readonly newMeterInitialLiters?: number | null;
  readonly lowerThanPreviousConfirmed?: boolean;
}

export interface ReadingCalculationResult {
  readonly consumptionLiters: number;
  readonly isLowerThanPrevious: boolean;
  readonly requiresConfirmation: boolean;
}

export interface AtypicalConsumptionResult {
  readonly isAtypical: boolean;
  readonly averageLiters: number | null;
  readonly ratio: number | null;
  readonly sampleCount: number;
  readonly message: string | null;
}

export interface MemberConsumptionInput {
  readonly memberId: string;
  readonly consumptionLiters: number;
}

export interface RatePerM3Result {
  readonly ratePerM3Reais: number;
  readonly rateCentsPerM3Exact: number;
  readonly ratePerM3Cents: number;
}

export interface ApportionmentItem {
  readonly memberId: string;
  readonly consumptionLiters: number;
  readonly chargeCents: number;
  readonly sharePercent: number;
  readonly shouldCreateLedgerEntry: boolean;
}

export interface ApportionmentResult {
  readonly totalCostCents: number;
  readonly totalConsumptionLiters: number;
  readonly rate: RatePerM3Result;
  readonly items: readonly ApportionmentItem[];
  readonly totalDistributedCents: number;
}

export interface LedgerEntrySnapshot {
  readonly direction: LedgerDirection;
  readonly amountCents: number;
  readonly paidCents: number;
  readonly dueDate: string;
  readonly status: PersistedLedgerStatus;
}

export interface LedgerSummary {
  readonly totalBilledCents: number;
  readonly totalPaidCents: number;
  readonly totalOpenCents: number;
  readonly totalOverdueCents: number;
  readonly collectionRatePercent: number;
}

export interface IndividualWhatsAppMessageInput {
  readonly associationName: string;
  readonly memberName: string;
  readonly periodLabel: string;
  readonly previousReadingLiters: number;
  readonly currentReadingLiters: number;
  readonly consumptionLiters: number;
  readonly ratePerM3Reais: number;
  readonly amountCents: number;
  readonly paidCents?: number;
  readonly dueDate: string;
  readonly pixKey?: string | null;
  readonly pixReceiverName?: string | null;
}

export interface MonthlySummaryCostCategoryItem {
  readonly category: CostCategory;
  readonly amountCents: number;
}

export interface MonthlySummaryMemberItem {
  readonly memberName: string;
  readonly consumptionLiters: number;
  readonly chargeCents: number;
  readonly status: ComputedLedgerStatus;
}

export interface MonthlySummaryWhatsAppInput {
  readonly associationName: string;
  readonly periodLabel: string;
  readonly totalCostCents: number;
  readonly costsByCategory: readonly MonthlySummaryCostCategoryItem[];
  readonly totalConsumptionLiters: number;
  readonly ratePerM3Reais: number;
  readonly members: readonly MonthlySummaryMemberItem[];
}

export interface LedgerCsvRow {
  readonly periodLabel: string;
  readonly memberName: string;
  readonly type: LedgerEntryType;
  readonly description: string;
  readonly amountCents: number;
  readonly paidCents: number;
  readonly dueDate: string;
  readonly status: ComputedLedgerStatus;
  readonly lastPaidAt: string | null;
}

export interface ReadingsApportionmentCsvRow {
  readonly memberName: string;
  readonly memberType: MemberType;
  readonly previousReadingLiters: number;
  readonly currentReadingLiters: number;
  readonly meterReplaced: boolean;
  readonly consumptionLiters: number;
  readonly ratePerM3Reais: number;
  readonly chargeCents: number;
}
