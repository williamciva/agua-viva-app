const MONTH_NAMES_PT_BR = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const PERIOD_ID_REGEX = /^(\d{4})-(\d{2})$/;

function assertFiniteNonNegative(value: number, fieldName: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${fieldName} must be a finite non-negative number.`);
  }
}

function assertSafeNonNegativeInteger(value: number, fieldName: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${fieldName} must be a non-negative safe integer.`);
  }
}

export function m3ToLiters(m3: number): number {
  assertFiniteNonNegative(m3, 'm3');
  return Math.round(m3 * 1000);
}

export function litersToM3(liters: number): number {
  assertSafeNonNegativeInteger(liters, 'liters');
  return liters / 1000;
}

export function reaisToCents(reais: number): number {
  assertFiniteNonNegative(reais, 'reais');
  return Math.round(reais * 100);
}

export function centsToReais(cents: number): number {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError('cents must be a safe integer.');
  }
  return cents / 100;
}

/**
 * Parses a decimal string typed by the user in pt-BR or en-US notation.
 * Supports values like "12,340", "12.340", "1.234,56", "1,234.56", "R$ 170,62".
 * Returns null for empty, negative, or malformed inputs.
 */
export function parseDecimalInput(raw: string): number | null {
  const cleaned = raw.trim().replace(/^R\$\s*/i, '').replace(/\s+/g, '');
  if (cleaned.length === 0 || cleaned.startsWith('-')) {
    return null;
  }

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  let normalized = cleaned;

  if (hasComma && hasDot) {
    const lastComma = cleaned.lastIndexOf(',');
    const lastDot = cleaned.lastIndexOf('.');
    if (lastComma > lastDot) {
      // pt-BR format: 1.234,56
      normalized = cleaned.replaceAll('.', '').replace(',', '.');
    } else {
      // en-US format: 1,234.56
      normalized = cleaned.replaceAll(',', '');
    }
  } else if (hasComma) {
    const commaCount = cleaned.split(',').length - 1;
    if (commaCount > 1) {
      return null;
    }
    normalized = cleaned.replace(',', '.');
  } else if (hasDot) {
    const dotCount = cleaned.split('.').length - 1;
    if (dotCount > 1) {
      return null;
    }
  }

  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    return null;
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }

  return parsed;
}

export function parseM3InputToLiters(raw: string): number | null {
  const parsed = parseDecimalInput(raw);
  if (parsed === null) {
    return null;
  }
  return m3ToLiters(parsed);
}

export function parseReaisInputToCents(raw: string): number | null {
  const parsed = parseDecimalInput(raw);
  if (parsed === null) {
    return null;
  }
  return reaisToCents(parsed);
}

export function formatNumberPtBr(value: number, fractionDigits: number): string {
  if (!Number.isFinite(value)) {
    throw new RangeError('value must be a finite number.');
  }
  const normalizedValue = Object.is(value, -0) ? 0 : value;
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  })
    .format(normalizedValue)
    .replaceAll('\u00A0', ' ');
}

export function formatCurrencyBrl(cents: number): string {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError('cents must be a safe integer.');
  }
  const isNegative = cents < 0;
  const formattedAbs = formatNumberPtBr(Math.abs(cents) / 100, 2);
  return isNegative ? `-R$ ${formattedAbs}` : `R$ ${formattedAbs}`;
}

export function formatM3(liters: number, includeUnit = true): string {
  assertSafeNonNegativeInteger(liters, 'liters');
  const formatted = formatNumberPtBr(liters / 1000, 3);
  return includeUnit ? `${formatted} m³` : formatted;
}

export function formatRatePerM3(ratePerM3Reais: number, includeUnit = true): string {
  assertFiniteNonNegative(ratePerM3Reais, 'ratePerM3Reais');
  const formatted = formatNumberPtBr(ratePerM3Reais, 4);
  return includeUnit ? `R$ ${formatted}/m³` : `R$ ${formatted}`;
}

export function formatRateCentsPerM3(ratePerM3Reais: number): string {
  assertFiniteNonNegative(ratePerM3Reais, 'ratePerM3Reais');
  const centsPerM3 = ratePerM3Reais * 100;
  return `${formatNumberPtBr(centsPerM3, 2)} ¢/m³`;
}

export function formatDatePtBr(isoDate: string): string {
  const match = ISO_DATE_REGEX.exec(isoDate.trim());
  if (match === null) {
    throw new RangeError(`Invalid ISO date "${isoDate}". Expected YYYY-MM-DD.`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcDate = new Date(Date.UTC(year, month - 1, day));

  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    throw new RangeError(`Invalid calendar date "${isoDate}".`);
  }

  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatPeriodLabel(periodId: string): string {
  const match = PERIOD_ID_REGEX.exec(periodId.trim());
  if (match === null) {
    throw new RangeError(`Invalid periodId "${periodId}". Expected YYYY-MM.`);
  }

  const year = match[1];
  const monthIndex = Number(match[2]) - 1;
  const monthName = MONTH_NAMES_PT_BR[monthIndex];

  if (monthName === undefined) {
    throw new RangeError(`Invalid month in periodId "${periodId}".`);
  }

  return `${monthName}/${year}`;
}

export function slugifyMemberName(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (slug.length === 0) {
    throw new RangeError('Member name must contain at least one alphanumeric character.');
  }

  return slug;
}

export function buildReadingId(periodId: string, memberId: string): string {
  return `${periodId}_${memberId}`;
}

export function buildRateioEntryId(periodId: string, memberId: string): string {
  return `rateio_${periodId}_${memberId}`;
}
