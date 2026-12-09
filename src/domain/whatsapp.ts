import {
  formatCurrencyBrl,
  formatDatePtBr,
  formatM3,
  formatRatePerM3,
} from './formatting';
import {
  calculateRemainingCents,
  getCostCategoryLabel,
  getLedgerStatusLabel,
} from './ledger';
import type {
  IndividualWhatsAppMessageInput,
  MonthlySummaryWhatsAppInput,
} from './types';

/**
 * Normalizes a Brazilian phone number for `wa.me/{phone}`.
 * Prepends country code `55` for 10- or 11-digit local numbers.
 * Returns null if no valid phone digits are present.
 */
export function sanitizePhoneForWhatsApp(phone: string | null | undefined): string | null {
  if (phone === null || phone === undefined) {
    return null;
  }

  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10) {
    return null;
  }

  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }

  return digits;
}

export function buildWhatsAppUrl(message: string, phone?: string | null): string {
  const sanitizedPhone = sanitizePhoneForWhatsApp(phone);
  const encodedText = encodeURIComponent(message);
  if (sanitizedPhone === null) {
    return `https://wa.me/?text=${encodedText}`;
  }
  return `https://wa.me/${sanitizedPhone}?text=${encodedText}`;
}

export function formatIndividualChargeMessage(input: IndividualWhatsAppMessageInput): string {
  const paidCents = input.paidCents ?? 0;
  const remainingCents = calculateRemainingCents(input.amountCents, paidCents);

  const lines: string[] = [
    `*${input.associationName}* — Cobrança de Água`,
    `Referência: *${input.periodLabel}*`,
    `Sócio: *${input.memberName}*`,
    '',
    `Leitura anterior: ${formatM3(input.previousReadingLiters)}`,
    `Leitura atual: ${formatM3(input.currentReadingLiters)}`,
    `Consumo: *${formatM3(input.consumptionLiters)}*`,
    `Tarifa: ${formatRatePerM3(input.ratePerM3Reais)}`,
    '',
    `Valor do mês: *${formatCurrencyBrl(input.amountCents)}*`,
  ];

  if (paidCents > 0 && remainingCents > 0) {
    lines.push(`Valor já pago: ${formatCurrencyBrl(paidCents)}`);
    lines.push(`Saldo restante: *${formatCurrencyBrl(remainingCents)}*`);
  }

  lines.push(`Vencimento: *${formatDatePtBr(input.dueDate)}*`);

  const trimmedPixKey = input.pixKey?.trim() ?? '';
  if (trimmedPixKey.length > 0) {
    lines.push('');
    lines.push(`Chave PIX: ${trimmedPixKey}`);
    const trimmedReceiver = input.pixReceiverName?.trim() ?? '';
    if (trimmedReceiver.length > 0) {
      lines.push(`Recebedor: ${trimmedReceiver}`);
    }
  }

  return lines.join('\n');
}

export function formatMonthlySummaryMessage(input: MonthlySummaryWhatsAppInput): string {
  const lines: string[] = [
    `*${input.associationName}* — Resumo Mensal`,
    `Referência: *${input.periodLabel}*`,
    '',
    `Custo total: *${formatCurrencyBrl(input.totalCostCents)}*`,
  ];

  for (const costItem of input.costsByCategory) {
    lines.push(`- ${getCostCategoryLabel(costItem.category)}: ${formatCurrencyBrl(costItem.amountCents)}`);
  }

  lines.push('');
  lines.push(`Consumo total: *${formatM3(input.totalConsumptionLiters)}*`);
  lines.push(`Tarifa: *${formatRatePerM3(input.ratePerM3Reais)}*`);
  lines.push('');
  lines.push('*Rateio por sócio:*');

  for (const member of input.members) {
    const statusLabel = getLedgerStatusLabel(member.status);
    lines.push(
      `• ${member.memberName}: ${formatM3(member.consumptionLiters)} | ${formatCurrencyBrl(member.chargeCents)} (${statusLabel})`,
    );
  }

  return lines.join('\n');
}
