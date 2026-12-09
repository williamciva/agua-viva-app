import { describe, expect, it } from 'vitest';
import {
  buildWhatsAppUrl,
  formatIndividualChargeMessage,
  formatMonthlySummaryMessage,
  sanitizePhoneForWhatsApp,
} from './whatsapp';

describe('WhatsApp message formatters and links', () => {
  describe('sanitizePhoneForWhatsApp and buildWhatsAppUrl', () => {
    it('normalizes Brazilian phone numbers and builds wa.me URLs', () => {
      expect(sanitizePhoneForWhatsApp('(55) 99988-7766')).toBe('5555999887766');
      expect(sanitizePhoneForWhatsApp('55 3528-1234')).toBe('555535281234');
      expect(sanitizePhoneForWhatsApp('+55 (55) 99988-7766')).toBe('5555999887766');
      expect(sanitizePhoneForWhatsApp('12345')).toBeNull();
      expect(sanitizePhoneForWhatsApp(null)).toBeNull();
      expect(sanitizePhoneForWhatsApp(undefined)).toBeNull();

      expect(buildWhatsAppUrl('Olá água', '(55) 99988-7766')).toBe(
        'https://wa.me/5555999887766?text=Ol%C3%A1%20%C3%A1gua',
      );
      expect(buildWhatsAppUrl('Resumo geral')).toBe(
        'https://wa.me/?text=Resumo%20geral',
      );
    });
  });

  describe('formatIndividualChargeMessage', () => {
    it('formats full individual charge with PIX details', () => {
      const msg = formatIndividualChargeMessage({
        associationName: 'Água Viva Campo Novo',
        memberName: 'João Cunha',
        periodLabel: 'Novembro/2026',
        previousReadingLiters: 120000,
        currentReadingLiters: 132500,
        consumptionLiters: 12500,
        ratePerM3Reais: 1.8159,
        amountCents: 2270,
        dueDate: '2026-12-06',
        pixKey: '12.345.678/0001-99',
        pixReceiverName: 'Associação Água Viva',
      });

      expect(msg).toContain('*Água Viva Campo Novo* — Cobrança de Água');
      expect(msg).toContain('Referência: *Novembro/2026*');
      expect(msg).toContain('Sócio: *João Cunha*');
      expect(msg).toContain('Leitura anterior: 120,000 m³');
      expect(msg).toContain('Leitura atual: 132,500 m³');
      expect(msg).toContain('Consumo: *12,500 m³*');
      expect(msg).toContain('Tarifa: R$ 1,8159/m³');
      expect(msg).toContain('Valor do mês: *R$ 22,70*');
      expect(msg).toContain('Vencimento: *06/12/2026*');
      expect(msg).toContain('Chave PIX: 12.345.678/0001-99');
      expect(msg).toContain('Recebedor: Associação Água Viva');
      expect(msg).not.toContain('Saldo restante:');
    });

    it('includes partial payment remaining balance and handles missing PIX/receiver', () => {
      const withPartialNoPix = formatIndividualChargeMessage({
        associationName: 'Água Viva Campo Novo',
        memberName: 'Colégio',
        periodLabel: 'Novembro/2026',
        previousReadingLiters: 50000,
        currentReadingLiters: 75000,
        consumptionLiters: 25000,
        ratePerM3Reais: 1.8159,
        amountCents: 4540,
        paidCents: 2000,
        dueDate: '2026-12-06',
      });

      expect(withPartialNoPix).toContain('Valor já pago: R$ 20,00');
      expect(withPartialNoPix).toContain('Saldo restante: *R$ 25,40*');
      expect(withPartialNoPix).not.toContain('Chave PIX:');

      const pixWithoutReceiver = formatIndividualChargeMessage({
        associationName: 'Água Viva Campo Novo',
        memberName: 'CTG',
        periodLabel: 'Novembro/2026',
        previousReadingLiters: 10000,
        currentReadingLiters: 20000,
        consumptionLiters: 10000,
        ratePerM3Reais: 1.5,
        amountCents: 1500,
        paidCents: 1500,
        dueDate: '2026-12-06',
        pixKey: 'agua@exemplo.com',
        pixReceiverName: '   ',
      });

      expect(pixWithoutReceiver).toContain('Chave PIX: agua@exemplo.com');
      expect(pixWithoutReceiver).not.toContain('Recebedor:');
      expect(pixWithoutReceiver).not.toContain('Saldo restante:');

      const pixWithUndefinedReceiver = formatIndividualChargeMessage({
        associationName: 'Água Viva Campo Novo',
        memberName: 'Salão',
        periodLabel: 'Novembro/2026',
        previousReadingLiters: 10000,
        currentReadingLiters: 20000,
        consumptionLiters: 10000,
        ratePerM3Reais: 1.5,
        amountCents: 1500,
        dueDate: '2026-12-06',
        pixKey: 'agua@exemplo.com',
      });

      expect(pixWithUndefinedReceiver).toContain('Chave PIX: agua@exemplo.com');
      expect(pixWithUndefinedReceiver).not.toContain('Recebedor:');
    });
  });

  describe('formatMonthlySummaryMessage', () => {
    it('formats monthly community summary with cost breakdown and member statuses', () => {
      const msg = formatMonthlySummaryMessage({
        associationName: 'Água Viva Campo Novo',
        periodLabel: 'Novembro/2026',
        totalCostCents: 22336,
        costsByCategory: [
          { category: 'electricity', amountCents: 20000 },
          { category: 'maintenance', amountCents: 2336 },
        ],
        totalConsumptionLiters: 123000,
        ratePerM3Reais: 1.8159,
        members: [
          {
            memberName: 'Colégio',
            consumptionLiters: 25000,
            chargeCents: 4540,
            status: 'paid',
          },
          {
            memberName: 'Dirceu',
            consumptionLiters: 10000,
            chargeCents: 1816,
            status: 'pending',
          },
        ],
      });

      expect(msg).toContain('*Água Viva Campo Novo* — Resumo Mensal');
      expect(msg).toContain('Custo total: *R$ 223,36*');
      expect(msg).toContain('- Eletricidade: R$ 200,00');
      expect(msg).toContain('- Manutenção: R$ 23,36');
      expect(msg).toContain('Consumo total: *123,000 m³*');
      expect(msg).toContain('Tarifa: *R$ 1,8159/m³*');
      expect(msg).toContain('• Colégio: 25,000 m³ | R$ 45,40 (Pago)');
      expect(msg).toContain('• Dirceu: 10,000 m³ | R$ 18,16 (Em aberto)');
    });
  });
});
