import {
  formatCurrencyBrl,
  formatDatePtBr,
  formatM3,
  formatRatePerM3,
} from './formatting';
import {
  calculateRemainingCents,
  getLedgerEntryTypeLabel,
  getLedgerStatusLabel,
  getMemberTypeLabel,
} from './ledger';
import type { LedgerCsvRow, ReadingsApportionmentCsvRow } from './types';

export const CSV_UTF8_BOM = '\uFEFF';
export const CSV_SEPARATOR = ';';
export const CSV_LINE_ENDING = '\r\n';

export function escapeCsvField(value: string): string {
  const needsQuotes =
    value.includes(CSV_SEPARATOR) ||
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r');

  if (!needsQuotes) {
    return value;
  }

  return `"${value.replaceAll('"', '""')}"`;
}

export function buildCsvDocument(
  headers: readonly string[],
  rows: readonly (readonly string[])[],
): string {
  const serializedRows = [
    headers.map(escapeCsvField).join(CSV_SEPARATOR),
    ...rows.map((row) => row.map(escapeCsvField).join(CSV_SEPARATOR)),
  ];

  return `${CSV_UTF8_BOM}${serializedRows.join(CSV_LINE_ENDING)}`;
}

const LEDGER_CSV_HEADERS = [
  'Referência',
  'Sócio',
  'Tipo',
  'Descrição/Motivo',
  'Valor (R$)',
  'Pago (R$)',
  'Saldo (R$)',
  'Vencimento',
  'Status',
  'Data do Último Pagamento',
] as const;

export function exportLedgerCsv(rows: readonly LedgerCsvRow[]): string {
  const dataRows = rows.map((row) => {
    const remainingCents = calculateRemainingCents(row.amountCents, row.paidCents);
    return [
      row.periodLabel,
      row.memberName,
      getLedgerEntryTypeLabel(row.type),
      row.description,
      formatCurrencyBrl(row.amountCents),
      formatCurrencyBrl(row.paidCents),
      formatCurrencyBrl(remainingCents),
      formatDatePtBr(row.dueDate),
      getLedgerStatusLabel(row.status),
      row.lastPaidAt !== null ? formatDatePtBr(row.lastPaidAt) : '',
    ];
  });

  return buildCsvDocument(LEDGER_CSV_HEADERS, dataRows);
}

const READINGS_APPORTIONMENT_CSV_HEADERS = [
  'Sócio',
  'Tipo',
  'Leitura Anterior (m³)',
  'Leitura Atual (m³)',
  'Troca de Hidrômetro',
  'Consumo (m³)',
  'Tarifa (R$/m³)',
  'Valor Rateado (R$)',
] as const;

export function exportReadingsApportionmentCsv(
  rows: readonly ReadingsApportionmentCsvRow[],
): string {
  const dataRows = rows.map((row) => [
    row.memberName,
    getMemberTypeLabel(row.memberType),
    formatM3(row.previousReadingLiters, false),
    formatM3(row.currentReadingLiters, false),
    row.meterReplaced ? 'Sim' : 'Não',
    formatM3(row.consumptionLiters, false),
    formatRatePerM3(row.ratePerM3Reais, false),
    formatCurrencyBrl(row.chargeCents),
  ]);

  return buildCsvDocument(READINGS_APPORTIONMENT_CSV_HEADERS, dataRows);
}
