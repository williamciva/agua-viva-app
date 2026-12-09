import { describe, expect, it } from 'vitest';
import {
  buildRateioEntryId,
  buildReadingId,
  centsToReais,
  formatCurrencyBrl,
  formatDatePtBr,
  formatM3,
  formatNumberPtBr,
  formatPeriodLabel,
  formatRateCentsPerM3,
  formatRatePerM3,
  litersToM3,
  m3ToLiters,
  parseDecimalInput,
  parseM3InputToLiters,
  parseReaisInputToCents,
  reaisToCents,
  slugifyMemberName,
} from './formatting';

describe('formatting and integer conversions', () => {
  describe('m3ToLiters and litersToM3', () => {
    it('converts m3 to integer liters avoiding IEEE-754 floating-point noise', () => {
      expect(m3ToLiters(0)).toBe(0);
      expect(m3ToLiters(11.55)).toBe(11550);
      expect(m3ToLiters(5963.85)).toBe(5963850);
      expect(m3ToLiters(183.12)).toBe(183120);
      expect(m3ToLiters(0.001)).toBe(1);
      expect(m3ToLiters(1.005)).toBe(1005);
    });

    it('rejects negative or non-finite m3 values', () => {
      expect(() => m3ToLiters(-0.001)).toThrow(RangeError);
      expect(() => m3ToLiters(Number.NaN)).toThrow(RangeError);
      expect(() => m3ToLiters(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    });

    it('converts integer liters back to m3', () => {
      expect(litersToM3(0)).toBe(0);
      expect(litersToM3(11550)).toBe(11.55);
      expect(litersToM3(85384)).toBe(85.384);
    });

    it('rejects negative or non-integer liters', () => {
      expect(() => litersToM3(-1)).toThrow(RangeError);
      expect(() => litersToM3(10.5)).toThrow(RangeError);
    });
  });

  describe('reaisToCents and centsToReais', () => {
    it('converts reais to integer cents accurately', () => {
      expect(reaisToCents(0)).toBe(0);
      expect(reaisToCents(170.62)).toBe(17062);
      expect(reaisToCents(223.36)).toBe(22336);
      expect(reaisToCents(19.99)).toBe(1999);
    });

    it('rejects negative or non-finite reais', () => {
      expect(() => reaisToCents(-1)).toThrow(RangeError);
      expect(() => reaisToCents(Number.NaN)).toThrow(RangeError);
    });

    it('converts cents to reais including signed integers', () => {
      expect(centsToReais(0)).toBe(0);
      expect(centsToReais(17062)).toBe(170.62);
      expect(centsToReais(-500)).toBe(-5);
    });

    it('rejects non-integer cents', () => {
      expect(() => centsToReais(12.3)).toThrow(RangeError);
    });
  });

  describe('parseDecimalInput / parseM3InputToLiters / parseReaisInputToCents', () => {
    it('parses pt-BR and en-US formatted numbers safely', () => {
      expect(parseDecimalInput('12,340')).toBe(12.34);
      expect(parseDecimalInput('12.340')).toBe(12.34);
      expect(parseDecimalInput('1.234,56')).toBe(1234.56);
      expect(parseDecimalInput('1,234.56')).toBe(1234.56);
      expect(parseDecimalInput('R$ 170,62')).toBe(170.62);
      expect(parseDecimalInput('  r$ 1.250,00 ')).toBe(1250);
      expect(parseDecimalInput('0')).toBe(0);
    });

    it('returns null for empty, negative, or malformed inputs', () => {
      expect(parseDecimalInput('')).toBeNull();
      expect(parseDecimalInput('   ')).toBeNull();
      expect(parseDecimalInput('-12,34')).toBeNull();
      expect(parseDecimalInput('12,34,56')).toBeNull();
      expect(parseDecimalInput('12.34.56')).toBeNull();
      expect(parseDecimalInput('abc')).toBeNull();
      expect(parseDecimalInput('12,')).toBeNull();
      expect(parseDecimalInput(',5')).toBeNull();
      expect(parseDecimalInput('1e999')).toBeNull();
      expect(parseDecimalInput('9'.repeat(400))).toBeNull();
    });

    it('converts parsed user input directly to liters and cents', () => {
      expect(parseM3InputToLiters('5963,850')).toBe(5963850);
      expect(parseM3InputToLiters('183.120')).toBe(183120);
      expect(parseM3InputToLiters('invalid')).toBeNull();

      expect(parseReaisInputToCents('R$ 223,36')).toBe(22336);
      expect(parseReaisInputToCents('1.234,56')).toBe(123456);
      expect(parseReaisInputToCents('')).toBeNull();
    });
  });

  describe('pt-BR display formatters', () => {
    it('formats numbers in pt-BR and normalizes negative zero', () => {
      expect(formatNumberPtBr(1234.56, 2)).toBe('1.234,56');
      expect(formatNumberPtBr(-0, 2)).toBe('0,00');
      expect(() => formatNumberPtBr(Number.POSITIVE_INFINITY, 2)).toThrow(RangeError);
    });

    it('formats currency in BRL', () => {
      expect(formatCurrencyBrl(0)).toBe('R$ 0,00');
      expect(formatCurrencyBrl(123456)).toBe('R$ 1.234,56');
      expect(formatCurrencyBrl(-1234)).toBe('-R$ 12,34');
      expect(() => formatCurrencyBrl(12.5)).toThrow(RangeError);
    });

    it('formats m3 with 3 decimal places with or without unit', () => {
      expect(formatM3(0)).toBe('0,000 m³');
      expect(formatM3(12340)).toBe('12,340 m³');
      expect(formatM3(5963850, false)).toBe('5.963,850');
    });

    it('formats unit rate in R$/m³ and ¢/m³', () => {
      expect(formatRatePerM3(1.4653)).toBe('R$ 1,4653/m³');
      expect(formatRatePerM3(1.4653, false)).toBe('R$ 1,4653');
      expect(formatRateCentsPerM3(1.4653)).toBe('146,53 ¢/m³');
    });

    it('formats ISO dates to DD/MM/AAAA and validates calendar dates', () => {
      expect(formatDatePtBr('2026-12-06')).toBe('06/12/2026');
      expect(formatDatePtBr('2024-02-29')).toBe('29/02/2024');
      expect(() => formatDatePtBr('06/12/2026')).toThrow(RangeError);
      expect(() => formatDatePtBr('2026-02-29')).toThrow(RangeError);
      expect(() => formatDatePtBr('2026-13-01')).toThrow(RangeError);
    });

    it('formats periodId YYYY-MM to Portuguese month label', () => {
      expect(formatPeriodLabel('2026-07')).toBe('Julho/2026');
      expect(formatPeriodLabel('2026-11')).toBe('Novembro/2026');
      expect(formatPeriodLabel('2026-03')).toBe('Março/2026');
      expect(() => formatPeriodLabel('2026-00')).toThrow(RangeError);
      expect(() => formatPeriodLabel('2026-13')).toThrow(RangeError);
      expect(() => formatPeriodLabel('nov-2026')).toThrow(RangeError);
    });
  });

  describe('slugs and deterministic IDs', () => {
    it('generates deterministic member slugs stripping Portuguese accents', () => {
      expect(slugifyMemberName('Colégio')).toBe('colegio');
      expect(slugifyMemberName('Posto de Saúde')).toBe('posto-de-saude');
      expect(slugifyMemberName('Salão')).toBe('salao');
      expect(slugifyMemberName('João Cunha')).toBe('joao-cunha');
      expect(slugifyMemberName('  Fabio   Dalponte  ')).toBe('fabio-dalponte');
      expect(() => slugifyMemberName('   ---   ')).toThrow(RangeError);
    });

    it('builds deterministic reading and rateio IDs', () => {
      expect(buildReadingId('2026-11', 'colegio')).toBe('2026-11_colegio');
      expect(buildRateioEntryId('2026-11', 'colegio')).toBe('rateio_2026-11_colegio');
    });
  });
});
