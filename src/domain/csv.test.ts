import { describe, expect, it } from 'vitest';
import {
  buildCsvDocument,
  CSV_LINE_ENDING,
  CSV_UTF8_BOM,
  escapeCsvField,
  exportLedgerCsv,
  exportReadingsApportionmentCsv,
} from './csv';

describe('PT-BR CSV exporter', () => {
  describe('escapeCsvField and buildCsvDocument', () => {
    it('escapes semicolons, quotes, and line breaks per RFC 4180', () => {
      expect(escapeCsvField('Simples')).toBe('Simples');
      expect(escapeCsvField('A;B')).toBe('"A;B"');
      expect(escapeCsvField('Nota "especial"')).toBe('"Nota ""especial"""');
      expect(escapeCsvField('Linha 1\nLinha 2')).toBe('"Linha 1\nLinha 2"');
      expect(escapeCsvField('Linha 1\rLinha 2')).toBe('"Linha 1\rLinha 2"');
    });

    it('prepends UTF-8 BOM and uses semicolon separator with CRLF endings', () => {
      const csv = buildCsvDocument(['Coluna A', 'Coluna B'], [['Valor 1', 'Valor;2']]);
      expect(csv.startsWith(CSV_UTF8_BOM)).toBe(true);
      expect(csv).toBe(`${CSV_UTF8_BOM}Coluna A;Coluna B${CSV_LINE_ENDING}Valor 1;"Valor;2"`);
    });
  });

  describe('exportLedgerCsv', () => {
    it('exports ledger rows with PT-BR headers, BRL currency, and dates', () => {
      const csv = exportLedgerCsv([
        {
          periodLabel: 'Novembro/2026',
          memberName: 'Colégio',
          type: 'rateio',
          description: 'Rateio mensal',
          amountCents: 4540,
          paidCents: 4540,
          dueDate: '2026-12-06',
          status: 'paid',
          lastPaidAt: '2026-12-05',
        },
        {
          periodLabel: 'Novembro/2026',
          memberName: 'João Cunha',
          type: 'manual_debit',
          description: 'Religação; material "extra"',
          amountCents: 5000,
          paidCents: 2000,
          dueDate: '2026-12-06',
          status: 'partial',
          lastPaidAt: null,
        },
      ]);

      expect(csv.startsWith(CSV_UTF8_BOM)).toBe(true);
      const lines = csv.slice(1).split(CSV_LINE_ENDING);
      expect(lines).toHaveLength(3);
      expect(lines[0]).toBe(
        'Referência;Sócio;Tipo;Descrição/Motivo;Valor (R$);Pago (R$);Saldo (R$);Vencimento;Status;Data do Último Pagamento',
      );
      expect(lines[1]).toBe(
        'Novembro/2026;Colégio;Rateio;Rateio mensal;R$ 45,40;R$ 45,40;R$ 0,00;06/12/2026;Pago;05/12/2026',
      );
      expect(lines[2]).toBe(
        'Novembro/2026;João Cunha;Débito manual;"Religação; material ""extra""";R$ 50,00;R$ 20,00;R$ 30,00;06/12/2026;Parcial;',
      );
    });
  });

  describe('exportReadingsApportionmentCsv', () => {
    it('exports readings, consumption, meter replacement flag, rate, and apportioned amount', () => {
      const csv = exportReadingsApportionmentCsv([
        {
          memberName: 'Colégio',
          memberType: 'community',
          previousReadingLiters: 5952300,
          currentReadingLiters: 5963850,
          meterReplaced: false,
          consumptionLiters: 11550,
          ratePerM3Reais: 1.8159,
          chargeCents: 2097,
        },
        {
          memberName: 'Dirceu',
          memberType: 'residential',
          previousReadingLiters: 1611000,
          currentReadingLiters: 4250,
          meterReplaced: true,
          consumptionLiters: 11450,
          ratePerM3Reais: 1.8159,
          chargeCents: 2079,
        },
      ]);

      expect(csv.startsWith(CSV_UTF8_BOM)).toBe(true);
      const lines = csv.slice(1).split(CSV_LINE_ENDING);
      expect(lines).toHaveLength(3);
      expect(lines[0]).toBe(
        'Sócio;Tipo;Leitura Anterior (m³);Leitura Atual (m³);Troca de Hidrômetro;Consumo (m³);Tarifa (R$/m³);Valor Rateado (R$)',
      );
      expect(lines[1]).toBe(
        'Colégio;Comunitária;5.952,300;5.963,850;Não;11,550;R$ 1,8159;R$ 20,97',
      );
      expect(lines[2]).toBe(
        'Dirceu;Residencial;1.611,000;4,250;Sim;11,450;R$ 1,8159;R$ 20,79',
      );
    });
  });
});
