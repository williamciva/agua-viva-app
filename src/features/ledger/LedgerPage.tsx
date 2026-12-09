import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Lock,
  LockOpen,
  MessageCircle,
  Paperclip,
  Plus,
  RotateCcw,
  ShieldAlert,
  Wallet,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { AttachmentLightbox } from '@/components/shared/AttachmentLightbox';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  buildWhatsAppUrl,
  calculateLedgerSummary,
  calculateRemainingCents,
  computeLedgerStatus,
  exportLedgerCsv,
  formatCurrencyBrl,
  formatDatePtBr,
  formatIndividualChargeMessage,
  formatMonthlySummaryMessage,
  formatPeriodLabel,
  getLedgerEntryTypeLabel,
  getLedgerStatusLabel,
  parseReaisInputToCents,
  type CostCategory,
} from '@/domain';
import { useAuth } from '@/features/auth/auth-context';
import { downloadCsvFile } from '@/lib/download';
import type { AttachmentRecord } from '@/services/attachments';
import type { LedgerDirection, LedgerEntryType, PaymentMethod } from '@/services/supabase';
import {
  cancelLedgerEntryRpc,
  closePeriodAccountingRpc,
  createManualLedgerEntry,
  fetchLedgerWorkspace,
  recordLedgerPaymentWithOptionalReceipt,
  reverseLedgerEntryRpc,
  unlockPeriodAccountingRpc,
  type LedgerEntryRow,
  type MemberRow,
  type PeriodRow,
} from './ledgerService';

type StatusFilter = 'all' | 'unpaid' | 'paid' | 'overdue' | 'cancelled';
type LedgerSortBy = 'recent' | 'name_asc' | 'name_desc' | 'amount_desc' | 'amount_asc';

export function LedgerPage() {
  const queryClient = useQueryClient();
  const { isAdmin, isSuperAdmin, profile } = useAuth();
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const { data, isLoading, error } = useQuery({
    queryKey: ['ledger-workspace'],
    queryFn: fetchLedgerWorkspace,
  });

  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('latest');
  const [selectedMemberId, setSelectedMemberId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<LedgerSortBy>('name_asc');

  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<AttachmentRecord | null>(null);

  // Payment modal/panel state
  const [payingEntry, setPayingEntry] = useState<LedgerEntryRow | null>(null);
  const [payAmountInput, setPayAmountInput] = useState('');
  const [payDate, setPayDate] = useState(todayIso);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('pix');
  const [payNote, setPayNote] = useState('');
  const [payReceiptFile, setPayReceiptFile] = useState<File | null>(null);

  // Reversal panel state (only for paid/partial entries)
  const [reversingEntry, setReversingEntry] = useState<LedgerEntryRow | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reopenCharge, setReopenCharge] = useState(true);

  // Cancellation panel state (only for unpaid entries)
  const [cancellingEntry, setCancellingEntry] = useState<LedgerEntryRow | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Manual entry panel state
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualMemberId, setManualMemberId] = useState('');
  const [manualType, setManualType] =
    useState<Exclude<LedgerEntryType, 'rateio' | 'reversal'>>('manual_debit');
  const [manualAmountInput, setManualAmountInput] = useState('');
  const [manualDueDate, setManualDueDate] = useState(todayIso);
  const [manualReason, setManualReason] = useState('');

  // Super Admin unlock accounting state
  const [showUnlockAccounting, setShowUnlockAccounting] = useState(false);
  const [unlockReason, setUnlockReason] = useState('');

  const resolvedPeriodId = useMemo(() => {
    if (selectedPeriodId !== 'latest') {
      return selectedPeriodId;
    }
    const firstRegular = data?.periods.find((p) => p.kind === 'regular');
    return firstRegular?.id ?? data?.periods[0]?.id ?? 'all';
  }, [selectedPeriodId, data?.periods]);

  const periodsById = useMemo(() => {
    const map = new Map<string, PeriodRow>();
    for (const p of data?.periods ?? []) {
      map.set(p.id, p);
    }
    return map;
  }, [data?.periods]);

  const membersById = useMemo(() => {
    const map = new Map<string, MemberRow>();
    for (const m of data?.members ?? []) {
      map.set(m.id, m);
    }
    return map;
  }, [data?.members]);

  const activePeriod = resolvedPeriodId !== 'all' ? (periodsById.get(resolvedPeriodId) ?? null) : null;

  const reversalsByRelatedId = useMemo(() => {
    const map = new Map<string, LedgerEntryRow[]>();
    for (const entry of data?.entries ?? []) {
      if (entry.type === 'reversal' && entry.related_entry_id) {
        const list = map.get(entry.related_entry_id) ?? [];
        list.push(entry);
        map.set(entry.related_entry_id, list);
      }
    }
    return map;
  }, [data?.entries]);

  const entryIdsSet = useMemo(
    () => new Set((data?.entries ?? []).map((e) => e.id)),
    [data?.entries],
  );

  const filteredEntries = useMemo(() => {
    const list = data?.entries ?? [];
    const filtered = list.filter((entry) => {
      // Group reversal rows inline with their original entry instead of rendering a duplicate card
      if (
        entry.type === 'reversal' &&
        entry.related_entry_id !== null &&
        entryIdsSet.has(entry.related_entry_id)
      ) {
        return false;
      }
      if (resolvedPeriodId !== 'all' && entry.period_id !== resolvedPeriodId) {
        return false;
      }
      if (selectedMemberId !== 'all' && entry.member_id !== selectedMemberId) {
        return false;
      }
      const computed = computeLedgerStatus(
        {
          direction: entry.direction,
          amountCents: entry.amount_cents,
          paidCents: entry.paid_cents,
          dueDate: entry.due_date,
          status: entry.status,
        },
        todayIso,
      );
      if (statusFilter === 'unpaid' && !['pending', 'partial', 'overdue'].includes(computed)) {
        return false;
      }
      if (statusFilter === 'paid' && computed !== 'paid') {
        return false;
      }
      if (statusFilter === 'overdue' && computed !== 'overdue') {
        return false;
      }
      if (statusFilter === 'cancelled' && computed !== 'cancelled') {
        return false;
      }
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      const nameA = membersById.get(a.member_id)?.name ?? a.member_id;
      const nameB = membersById.get(b.member_id)?.name ?? b.member_id;
      switch (sortBy) {
        case 'name_asc':
          return nameA.localeCompare(nameB, 'pt-BR') || b.created_at.localeCompare(a.created_at);
        case 'name_desc':
          return nameB.localeCompare(nameA, 'pt-BR') || b.created_at.localeCompare(a.created_at);
        case 'amount_desc':
          return b.amount_cents - a.amount_cents || nameA.localeCompare(nameB, 'pt-BR');
        case 'amount_asc':
          return a.amount_cents - b.amount_cents || nameA.localeCompare(nameB, 'pt-BR');
        case 'recent':
          return b.created_at.localeCompare(a.created_at);
      }
    });
    return sorted;
  }, [
    data?.entries,
    entryIdsSet,
    resolvedPeriodId,
    selectedMemberId,
    statusFilter,
    sortBy,
    membersById,
    todayIso,
  ]);

  const summary = useMemo(
    () =>
      calculateLedgerSummary(
        filteredEntries.map((e) => ({
          direction: e.direction,
          amountCents: e.amount_cents,
          paidCents: e.paid_cents,
          dueDate: e.due_date,
          status: e.status,
        })),
        todayIso,
      ),
    [filteredEntries, todayIso],
  );

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['ledger-workspace'] });
    void queryClient.invalidateQueries({ queryKey: ['periods-list'] });
    void queryClient.invalidateQueries({ queryKey: ['period-detail'] });
    void queryClient.invalidateQueries({ queryKey: ['members-summary'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard-data'] });
  };

  const paymentMutation = useMutation({
    mutationFn: async (params: {
      readonly entry: LedgerEntryRow;
      readonly amountCents: number;
      readonly paidAt: string;
      readonly method: PaymentMethod | null;
      readonly note: string | null;
      readonly receiptFile: File | null;
    }) => {
      if (!profile) throw new Error('Perfil não carregado.');
      return recordLedgerPaymentWithOptionalReceipt({
        entryId: params.entry.id,
        periodId: params.entry.period_id,
        amountCents: params.amountCents,
        paidAt: params.paidAt,
        method: params.method,
        note: params.note,
        receiptFile: params.receiptFile,
        uploadedBy: profile.id,
      });
    },
    onSuccess: () => {
      setActionError(null);
      setPayingEntry(null);
      setPayReceiptFile(null);
      setPayNote('');
      invalidateAll();
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Erro ao registrar pagamento.');
    },
  });

  const manualMutation = useMutation({
    mutationFn: async () => {
      if (!profile) throw new Error('Perfil não carregado.');
      if (!activePeriod) throw new Error('Selecione um período específico para lançar.');
      if (!manualMemberId) throw new Error('Selecione o sócio.');
      const amountCents = parseReaisInputToCents(manualAmountInput);
      if (amountCents === null || amountCents <= 0) {
        throw new Error('Informe um valor válido maior que R$ 0,00.');
      }
      const direction: LedgerDirection = manualType === 'manual_credit' ? 'credit' : 'debit';
      return createManualLedgerEntry({
        periodId: activePeriod.id,
        memberId: manualMemberId,
        type: manualType,
        direction,
        amountCents,
        dueDate: manualDueDate || activePeriod.due_date,
        reason: manualReason,
        createdBy: profile.id,
      });
    },
    onSuccess: () => {
      setActionError(null);
      setShowManualForm(false);
      setManualAmountInput('');
      setManualReason('');
      invalidateAll();
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Erro ao criar lançamento.');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      if (!cancellingEntry) throw new Error('Nenhum lançamento selecionado.');
      return cancelLedgerEntryRpc({
        entryId: cancellingEntry.id,
        reason: cancelReason,
      });
    },
    onSuccess: () => {
      setActionError(null);
      setCancellingEntry(null);
      setCancelReason('');
      invalidateAll();
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Erro ao cancelar cobrança.');
    },
  });

  const reverseMutation = useMutation({
    mutationFn: async () => {
      if (!reversingEntry) throw new Error('Nenhum lançamento selecionado.');
      return reverseLedgerEntryRpc({
        entryId: reversingEntry.id,
        reason: reverseReason,
        reopenCharge: reversingEntry.type === 'rateio' && reopenCharge,
      });
    },
    onSuccess: () => {
      setActionError(null);
      setReversingEntry(null);
      setReverseReason('');
      setReopenCharge(true);
      invalidateAll();
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Erro ao estornar.');
    },
  });

  const closeAccountingMutation = useMutation({
    mutationFn: () => closePeriodAccountingRpc(activePeriod!.id),
    onSuccess: () => {
      setActionError(null);
      invalidateAll();
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Erro ao fechar contabilidade.');
    },
  });

  const unlockAccountingMutation = useMutation({
    mutationFn: () =>
      unlockPeriodAccountingRpc({
        periodId: activePeriod!.id,
        reason: unlockReason,
      }),
    onSuccess: () => {
      setActionError(null);
      setUnlockReason('');
      setShowUnlockAccounting(false);
      invalidateAll();
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Erro ao destravar contabilidade.');
    },
  });

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
  };

  const buildEntryWhatsAppMessage = (entry: LedgerEntryRow): string => {
    const member = membersById.get(entry.member_id);
    const period = periodsById.get(entry.period_id);
    const reading = data?.readingsByPeriodMember.get(`${entry.period_id}_${entry.member_id}`);
    const rateReais =
      period && period.total_consumption_liters > 0
        ? (period.total_cost_cents * 10) / period.total_consumption_liters
        : 0;

    return formatIndividualChargeMessage({
      associationName: data?.settings?.association_name ?? 'Água Viva Campo Novo',
      memberName: member?.name ?? entry.member_id,
      periodLabel: period?.label ?? formatPeriodLabel(entry.period_id),
      previousReadingLiters: reading?.previous_reading_liters ?? 0,
      currentReadingLiters: reading?.current_reading_liters ?? 0,
      consumptionLiters: reading?.consumption_liters ?? 0,
      ratePerM3Reais: rateReais,
      amountCents: entry.amount_cents,
      paidCents: entry.paid_cents,
      dueDate: entry.due_date,
      pixKey: data?.settings?.pix_key,
      pixReceiverName: data?.settings?.pix_receiver_name,
    });
  };

  const buildPeriodMonthlySummaryMessage = (): string | null => {
    if (!activePeriod || !data) return null;
    const periodCosts = data.costsByPeriod.get(activePeriod.id) ?? [];
    const costTotals = new Map<CostCategory, number>();
    for (const c of periodCosts) {
      costTotals.set(c.category, (costTotals.get(c.category) ?? 0) + c.amount_cents);
    }

    const rateReais =
      activePeriod.total_consumption_liters > 0
        ? (activePeriod.total_cost_cents * 10) / activePeriod.total_consumption_liters
        : 0;

    const periodEntries = data.entries.filter(
      (e) => e.period_id === activePeriod.id && e.type === 'rateio' && e.status !== 'cancelled',
    );

    return formatMonthlySummaryMessage({
      associationName: data.settings?.association_name ?? 'Água Viva Campo Novo',
      periodLabel: activePeriod.label,
      totalCostCents: activePeriod.total_cost_cents,
      costsByCategory: Array.from(costTotals.entries()).map(([category, amountCents]) => ({
        category,
        amountCents,
      })),
      totalConsumptionLiters: activePeriod.total_consumption_liters,
      ratePerM3Reais: rateReais,
      members: periodEntries.map((entry) => {
        const member = membersById.get(entry.member_id);
        const reading = data.readingsByPeriodMember.get(`${entry.period_id}_${entry.member_id}`);
        return {
          memberName: member?.name ?? entry.member_id,
          consumptionLiters: reading?.consumption_liters ?? 0,
          chargeCents: entry.amount_cents,
          status: computeLedgerStatus(
            {
              direction: entry.direction,
              amountCents: entry.amount_cents,
              paidCents: entry.paid_cents,
              dueDate: entry.due_date,
              status: entry.status,
            },
            todayIso,
          ),
        };
      }),
    });
  };

  const handleExportCsv = () => {
    const csv = exportLedgerCsv(
      filteredEntries.map((entry) => {
        const payments = data?.paymentsByEntryId.get(entry.id) ?? [];
        return {
          periodLabel: periodsById.get(entry.period_id)?.label ?? formatPeriodLabel(entry.period_id),
          memberName: membersById.get(entry.member_id)?.name ?? entry.member_id,
          type: entry.type,
          description: entry.reason ?? getLedgerEntryTypeLabel(entry.type),
          amountCents: entry.amount_cents,
          paidCents: entry.paid_cents,
          dueDate: entry.due_date,
          status: computeLedgerStatus(
            {
              direction: entry.direction,
              amountCents: entry.amount_cents,
              paidCents: entry.paid_cents,
              dueDate: entry.due_date,
              status: entry.status,
            },
            todayIso,
          ),
          lastPaidAt: payments[0]?.paid_at ?? null,
        };
      }),
    );
    const suffix = activePeriod ? activePeriod.id : 'todos';
    downloadCsvFile(`contabilidade-${suffix}.csv`, csv);
  };

  const openPaymentPanel = (entry: LedgerEntryRow) => {
    const remaining = calculateRemainingCents(entry.amount_cents, entry.paid_cents);
    setActionError(null);
    setPayingEntry(entry);
    setPayAmountInput((remaining / 100).toFixed(2).replace('.', ','));
    setPayDate(todayIso);
    setPayMethod('pix');
    setPayNote('');
    setPayReceiptFile(null);
  };

  const canMutateActivePeriod =
    isAdmin && activePeriod !== null && !activePeriod.accounting_locked;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Contabilidade</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Cobranças, baixas, lançamentos manuais e estornos.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11"
            onClick={handleExportCsv}
            disabled={filteredEntries.length === 0}
          >
            <Download className="size-4" />
            Exportar CSV
          </Button>

          {activePeriod && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11"
              onClick={() => {
                const msg = buildPeriodMonthlySummaryMessage();
                if (msg) void copyText('monthly-summary', msg);
              }}
            >
              {copiedId === 'monthly-summary' ? (
                <Check className="size-4 text-emerald-600" />
              ) : (
                <MessageCircle className="size-4" />
              )}
              {copiedId === 'monthly-summary' ? 'Resumo copiado!' : 'Resumo WhatsApp'}
            </Button>
          )}

          {canMutateActivePeriod && (
            <Button
              type="button"
              size="sm"
              className="min-h-11"
              onClick={() => {
                setShowManualForm((v) => !v);
                setManualDueDate(activePeriod.due_date);
                if (!manualMemberId && data?.members[0]) {
                  setManualMemberId(data.members[0].id);
                }
              }}
            >
              {showManualForm ? <X className="size-4" /> : <Plus className="size-4" />}
              {showManualForm ? 'Fechar' : 'Lançamento manual'}
            </Button>
          )}
        </div>
      </div>

      {/* Filters & Sorting */}
      <div className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="filter-period">Período</Label>
            <Select value={resolvedPeriodId} onValueChange={setSelectedPeriodId}>
              <SelectTrigger id="filter-period">
                <SelectValue placeholder="Selecione o período" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os períodos</SelectItem>
                {(data?.periods ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.label} {p.accounting_locked ? '· Fechado' : '· Aberto'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="filter-member">Sócio</Label>
            <Select value={selectedMemberId} onValueChange={setSelectedMemberId}>
              <SelectTrigger id="filter-member">
                <SelectValue placeholder="Todos os sócios" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os sócios</SelectItem>
                {(data?.members ?? []).map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ledger-sort">Ordenar por</Label>
            <Select
              value={sortBy}
              onValueChange={(value) => setSortBy(value as LedgerSortBy)}
            >
              <SelectTrigger id="ledger-sort">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="name_asc">Nome (A → Z)</SelectItem>
                <SelectItem value="name_desc">Nome (Z → A)</SelectItem>
                <SelectItem value="amount_desc">Maior valor</SelectItem>
                <SelectItem value="amount_asc">Menor valor</SelectItem>
                <SelectItem value="recent">Mais recentes</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-border pt-3.5">
          {(
            [
              { value: 'all', label: 'Todos' },
              { value: 'unpaid', label: 'Não pagos' },
              { value: 'paid', label: 'Pagos' },
              { value: 'overdue', label: 'Vencidos' },
              { value: 'cancelled', label: 'Cancelados / Estornados' },
            ] as const
          ).map((tab) => (
            <Button
              key={tab.value}
              type="button"
              size="sm"
              variant={statusFilter === tab.value ? 'default' : 'outline'}
              onClick={() => setStatusFilter(tab.value)}
            >
              {tab.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-muted-foreground">Total Faturado</p>
            <p className="mt-1.5 text-xl font-semibold tabular-nums">
              {formatCurrencyBrl(summary.totalBilledCents)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-muted-foreground">Arrecadado</p>
            <p className="mt-1.5 text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatCurrencyBrl(summary.totalPaidCents)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {summary.collectionRatePercent.toFixed(1)}% quitado
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-muted-foreground">Em Aberto</p>
            <p className="mt-1.5 text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {formatCurrencyBrl(summary.totalOpenCents)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-muted-foreground">Vencido</p>
            <p className="mt-1.5 text-xl font-semibold tabular-nums text-destructive">
              {formatCurrencyBrl(summary.totalOverdueCents)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Period Accounting Lock Bar */}
      {activePeriod && (
        <Card>
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-sm">
              {activePeriod.accounting_locked ? (
                <Lock className="size-4 shrink-0 text-muted-foreground" />
              ) : (
                <LockOpen className="size-4 shrink-0 text-emerald-600" />
              )}
              <div>
                <p className="font-semibold">
                  Contabilidade de {activePeriod.label}:{' '}
                  {activePeriod.accounting_locked ? 'Fechada (travada)' : 'Em aberto'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {activePeriod.accounting_locked
                    ? 'Pagamentos, lançamentos e comprovantes deste período estão imutáveis.'
                    : activePeriod.readings_locked
                      ? 'Pronta para receber pagamentos, comprovantes e ajustes.'
                      : 'Feche primeiro as leituras deste período antes de encerrar a contabilidade.'}
                </p>
              </div>
            </div>

            {isAdmin && activePeriod.readings_locked && !activePeriod.accounting_locked && (
              <Button
                type="button"
                variant="outline"
                disabled={closeAccountingMutation.isPending}
                onClick={() => closeAccountingMutation.mutate()}
              >
                <Lock className="size-4" />
                {closeAccountingMutation.isPending ? 'Fechando...' : 'Fechar Contabilidade'}
              </Button>
            )}

            {isSuperAdmin && activePeriod.accounting_locked && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowUnlockAccounting((v) => !v)}
              >
                <LockOpen className="size-4" />
                Destravar Contabilidade
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {showUnlockAccounting && isSuperAdmin && activePeriod?.accounting_locked && (
        <Card className="border-amber-300">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-amber-900">
              <ShieldAlert className="size-5" />
              Destravar Contabilidade ({activePeriod.label})
            </CardTitle>
            <CardDescription>
              Ação exclusiva de Super Admin, registrada permanentemente em <code>audit_logs</code>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="unlock-acc-reason" required>
                Justificativa (mín. 5 caracteres)
              </Label>
              <Input
                id="unlock-acc-reason"
                required
                value={unlockReason}
                onChange={(e) => setUnlockReason(e.target.value)}
                placeholder="Ex.: Registro de comprovante recebido em atraso"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowUnlockAccounting(false)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={unlockAccountingMutation.isPending}
                onClick={() => unlockAccountingMutation.mutate()}
              >
                {unlockAccountingMutation.isPending ? 'Destravando...' : 'Confirmar destravamento'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {(error || actionError) && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{actionError ?? (error instanceof Error ? error.message : 'Erro ao carregar dados.')}</span>
        </div>
      )}

      {/* Manual Entry Form */}
      {showManualForm && canMutateActivePeriod && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="text-base">
              Novo lançamento manual — {activePeriod.label}
            </CardTitle>
            <CardDescription>
              Justificativa obrigatória (mínimo 5 caracteres) para trilha contábil.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                manualMutation.mutate();
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              <div className="space-y-1.5">
                <Label htmlFor="manual-member" required>
                  Sócio
                </Label>
                <Select value={manualMemberId} onValueChange={setManualMemberId}>
                  <SelectTrigger id="manual-member">
                    <SelectValue placeholder="Selecione o sócio" />
                  </SelectTrigger>
                  <SelectContent>
                    {(data?.members ?? []).map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="manual-type" required>
                  Tipo
                </Label>
                <Select
                  value={manualType}
                  onValueChange={(value) =>
                    setManualType(value as Exclude<LedgerEntryType, 'rateio' | 'reversal'>)
                  }
                >
                  <SelectTrigger id="manual-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manual_debit">Débito manual (cobrança extra)</SelectItem>
                    <SelectItem value="manual_credit">Crédito manual (reembolso)</SelectItem>
                    <SelectItem value="adjustment">Ajuste de saldo</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="manual-amount" required>
                  Valor (R$)
                </Label>
                <Input
                  id="manual-amount"
                  type="text"
                  inputMode="decimal"
                  required
                  value={manualAmountInput}
                  onChange={(e) => setManualAmountInput(e.target.value)}
                  placeholder="25,00"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="manual-due" required>
                  Vencimento
                </Label>
                <Input
                  id="manual-due"
                  type="date"
                  required
                  value={manualDueDate}
                  onChange={(e) => setManualDueDate(e.target.value)}
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="manual-reason" required>
                  Justificativa (mín. 5 caracteres)
                </Label>
                <Input
                  id="manual-reason"
                  required
                  value={manualReason}
                  onChange={(e) => setManualReason(e.target.value)}
                  placeholder="Ex.: Taxa de religação ou conserto individual"
                />
              </div>

              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="outline" onClick={() => setShowManualForm(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={manualMutation.isPending}>
                  {manualMutation.isPending ? 'Salvando...' : 'Criar lançamento'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Payment Recording Panel */}
      {payingEntry && (
        <Card className="border-emerald-300">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Wallet className="size-4 text-emerald-700" />
              Registrar pagamento — {membersById.get(payingEntry.member_id)?.name ?? payingEntry.member_id}
            </CardTitle>
            <CardDescription>
              Saldo restante:{' '}
              <strong>
                {formatCurrencyBrl(
                  calculateRemainingCents(payingEntry.amount_cents, payingEntry.paid_cents),
                )}
              </strong>
              . Você pode informar valor parcial ou total e anexar comprovante (foto ou PDF).
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="pay-amount" required>
                Valor recebido (R$)
              </Label>
              <Input
                id="pay-amount"
                type="text"
                inputMode="decimal"
                required
                value={payAmountInput}
                onChange={(e) => setPayAmountInput(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="pay-date" required>
                Data do pagamento
              </Label>
              <Input
                id="pay-date"
                type="date"
                required
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pay-method">Forma de pagamento</Label>
              <Select
                value={payMethod}
                onValueChange={(value) => setPayMethod(value as PaymentMethod)}
              >
                <SelectTrigger id="pay-method">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pix">PIX</SelectItem>
                  <SelectItem value="cash">Dinheiro</SelectItem>
                  <SelectItem value="transfer">Transferência</SelectItem>
                  <SelectItem value="other">Outro</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="pay-note">Observação (opcional)</Label>
              <Input
                id="pay-note"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="Ex.: Comprovante enviado no WhatsApp"
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="pay-receipt">Comprovante opcional (Foto ou PDF até 2 MB)</Label>
              <Input
                id="pay-receipt"
                type="file"
                accept="image/webp,image/jpeg,image/png,application/pdf"
                onChange={(e) => setPayReceiptFile(e.target.files?.[0] ?? null)}
              />
            </div>

            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setPayingEntry(null)}>
                Cancelar
              </Button>
              <Button
                type="button"
                disabled={paymentMutation.isPending}
                onClick={() => {
                  const cents = parseReaisInputToCents(payAmountInput);
                  if (cents === null || cents <= 0) {
                    setActionError('Informe um valor de pagamento válido.');
                    return;
                  }
                  paymentMutation.mutate({
                    entry: payingEntry,
                    amountCents: cents,
                    paidAt: payDate,
                    method: payMethod,
                    note: payNote,
                    receiptFile: payReceiptFile,
                  });
                }}
              >
                {paymentMutation.isPending ? 'Registrando...' : 'Confirmar pagamento'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Cancellation Panel (unpaid entries only) */}
      {cancellingEntry && (
        <Card className="border-amber-300">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-amber-800 dark:text-amber-300">
              <Ban className="size-4" />
              Cancelar cobrança — {membersById.get(cancellingEntry.member_id)?.name}
            </CardTitle>
            <CardDescription>
              Esta cobrança ainda não foi paga ({formatCurrencyBrl(cancellingEntry.amount_cents)}).
              Ao cancelar, ela sairá das pendências e ficará registrada no histórico de
              cancelamento e na auditoria.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="cancel-reason" required>
                Motivo do cancelamento (mín. 5 caracteres)
              </Label>
              <Input
                id="cancel-reason"
                required
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Ex.: Cobrança duplicada ou unidade isenta"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCancellingEntry(null)}>
                Voltar
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={cancelMutation.isPending}
                onClick={() => cancelMutation.mutate()}
              >
                {cancelMutation.isPending ? 'Cancelando...' : 'Confirmar cancelamento'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Reversal Panel (paid/partial entries only) */}
      {reversingEntry && (
        <Card className="border-red-300">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-destructive">
              <RotateCcw className="size-4" />
              Estornar lançamento — {membersById.get(reversingEntry.member_id)?.name}
            </CardTitle>
            <CardDescription>
              O histórico contábil nunca é apagado: o lançamento original é marcado como estornado e
              um lançamento de estorno vinculado é registrado em auditoria.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="reverse-reason" required>
                Justificativa (mín. 5 caracteres)
              </Label>
              <Input
                id="reverse-reason"
                required
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="Ex.: Baixa feita por engano / pagamento não realizado"
              />
            </div>

            {reversingEntry.type === 'rateio' && (
              <label className="flex min-h-11 items-start gap-2.5 rounded-lg border border-border bg-muted/40 p-3.5 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={reopenCharge}
                  onChange={(e) => setReopenCharge(e.target.checked)}
                  className="mt-0.5 size-4"
                />
                <span>
                  <strong className="block font-medium text-foreground">
                    Reabrir cobrança de rateio em aberto ({formatCurrencyBrl(reversingEntry.amount_cents)})
                  </strong>
                  <span className="text-xs text-muted-foreground">
                    Gera um novo débito pendente com o mesmo valor e vencimento (
                    {formatDatePtBr(reversingEntry.due_date)}).
                  </span>
                </span>
              </label>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setReversingEntry(null)}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={reverseMutation.isPending}
                onClick={() => reverseMutation.mutate()}
              >
                {reverseMutation.isPending ? 'Estornando...' : 'Confirmar estorno'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Ledger Entries List */}
      {isLoading ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Carregando contabilidade...
          </CardContent>
        </Card>
      ) : filteredEntries.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Nenhum lançamento encontrado com os filtros selecionados.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredEntries.map((entry) => {
            const member = membersById.get(entry.member_id);
            const period = periodsById.get(entry.period_id);
            const payments = data?.paymentsByEntryId.get(entry.id) ?? [];
            const remainingCents = calculateRemainingCents(entry.amount_cents, entry.paid_cents);
            const computedStatus = computeLedgerStatus(
              {
                direction: entry.direction,
                amountCents: entry.amount_cents,
                paidCents: entry.paid_cents,
                dueDate: entry.due_date,
                status: entry.status,
              },
              todayIso,
            );
            const entryUnlocked = isAdmin && period !== undefined && !period.accounting_locked;
            const canPay =
              entryUnlocked &&
              entry.direction === 'debit' &&
              entry.status !== 'cancelled' &&
              remainingCents > 0;
            const canCancel =
              entryUnlocked &&
              entry.status !== 'cancelled' &&
              entry.type !== 'reversal' &&
              entry.paid_cents === 0;
            const canReverse =
              entryUnlocked &&
              entry.status !== 'cancelled' &&
              entry.type !== 'reversal' &&
              entry.paid_cents > 0;

            const whatsappMsg = buildEntryWhatsAppMessage(entry);
            const whatsappHref = buildWhatsAppUrl(whatsappMsg, member?.phone);

            const entryReversals = reversalsByRelatedId.get(entry.id) ?? [];
            const isReversed =
              entry.type === 'reversal' ||
              entryReversals.length > 0 ||
              (computedStatus === 'cancelled' && entry.paid_cents > 0);
            const isCancelledUnpaid = computedStatus === 'cancelled' && entry.paid_cents === 0;
            const isExtra =
              entry.type === 'manual_debit' ||
              entry.type === 'manual_credit' ||
              entry.type === 'adjustment';

            const cardAccentClass = isReversed
              ? 'border-l-4 border-l-amber-500 bg-amber-50/30 dark:bg-amber-950/15'
              : isCancelledUnpaid
                ? 'border-l-4 border-l-slate-400 opacity-80 dark:border-l-slate-600'
                : isExtra
                  ? entry.direction === 'credit'
                    ? 'border-l-4 border-l-emerald-500 bg-emerald-50/25 dark:bg-emerald-950/15'
                    : 'border-l-4 border-l-sky-500 bg-sky-50/30 dark:bg-sky-950/20'
                  : undefined;

            return (
              <Card key={entry.id} className={cardAccentClass}>
                <CardContent className="space-y-3.5 p-5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-base font-semibold text-foreground">
                          {member?.name ?? entry.member_id}
                        </p>
                        {isExtra && (
                          <Badge
                            variant="outline"
                            className={
                              entry.direction === 'credit'
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                            }
                          >
                            Extra · {getLedgerEntryTypeLabel(entry.type)}
                          </Badge>
                        )}
                        {entry.type === 'reversal' || entry.direction === 'credit' ? (
                          <Badge variant="outline">Aplicado</Badge>
                        ) : (
                          <Badge
                            variant={
                              computedStatus === 'paid'
                                ? 'success'
                                : computedStatus === 'overdue'
                                  ? 'destructive'
                                  : computedStatus === 'partial' || isReversed
                                    ? 'warning'
                                    : 'secondary'
                            }
                          >
                            {computedStatus === 'cancelled'
                              ? entry.paid_cents > 0
                                ? 'Estornado'
                                : 'Cancelado'
                              : getLedgerStatusLabel(computedStatus)}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {period?.label ?? entry.period_id} · {getLedgerEntryTypeLabel(entry.type)} ·
                        Venc. {formatDatePtBr(entry.due_date)}
                        {entry.reason ? ` · ${entry.reason}` : ''}
                      </p>
                    </div>

                    <div className="text-left sm:text-right">
                      <p className="text-lg font-semibold tabular-nums">
                        {formatCurrencyBrl(entry.amount_cents)}
                      </p>
                      {entry.paid_cents > 0 && remainingCents > 0 && (
                        <p className="text-xs tabular-nums text-amber-600 dark:text-amber-400">
                          Pago {formatCurrencyBrl(entry.paid_cents)} · Saldo{' '}
                          {formatCurrencyBrl(remainingCents)}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Payments, receipts & inline reversal history */}
                  {(payments.length > 0 || (reversalsByRelatedId.get(entry.id)?.length ?? 0) > 0) && (
                    <div className="space-y-1.5 rounded-lg border border-border bg-muted/30 p-3 text-xs">
                      {payments.map((pay) => {
                        const receipts = data?.attachmentsByPaymentId.get(pay.id) ?? [];
                        return (
                          <div
                            key={pay.id}
                            className="flex flex-wrap items-center justify-between gap-2"
                          >
                            <span>
                              <CheckCircle2 className="mr-1 inline size-3.5 text-emerald-600 dark:text-emerald-400" />
                              Pago <strong className="tabular-nums">{formatCurrencyBrl(pay.amount_cents)}</strong> em{' '}
                              {formatDatePtBr(pay.paid_at)}
                              {pay.method ? ` (${pay.method.toUpperCase()})` : ''}
                            </span>
                            {receipts.map((att) => (
                              <button
                                key={att.id}
                                type="button"
                                onClick={() => setPreviewAttachment(att)}
                                className="inline-flex min-h-8 items-center gap-1 font-medium text-primary hover:underline cursor-pointer"
                              >
                                {att.mime_type === 'application/pdf' ? (
                                  <FileText className="size-3.5" />
                                ) : (
                                  <Paperclip className="size-3.5" />
                                )}
                                Comprovante
                              </button>
                            ))}
                          </div>
                        );
                      })}

                      {(reversalsByRelatedId.get(entry.id) ?? []).map((rev) => (
                        <div
                          key={rev.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-amber-700 dark:text-amber-300"
                        >
                          <span>
                            <RotateCcw className="mr-1 inline size-3.5" />
                            Estornado <strong className="tabular-nums">{formatCurrencyBrl(rev.amount_cents)}</strong> em{' '}
                            {formatDatePtBr(rev.created_at.slice(0, 10))}
                            {rev.reason ? ` · Motivo: ${rev.reason}` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Row Actions */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {canPay && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          className="min-h-11"
                          disabled={paymentMutation.isPending}
                          onClick={() =>
                            paymentMutation.mutate({
                              entry,
                              amountCents: remainingCents,
                              paidAt: todayIso,
                              method: 'pix',
                              note: null,
                              receiptFile: null,
                            })
                          }
                        >
                          <Check className="size-4" />
                          Quitar ({formatCurrencyBrl(remainingCents)})
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-11"
                          onClick={() => openPaymentPanel(entry)}
                        >
                          <Wallet className="size-4" />
                          Parcial / Comprovante
                        </Button>
                      </>
                    )}

                    {canCancel && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-11 text-destructive hover:text-destructive"
                        onClick={() => {
                          setActionError(null);
                          setReversingEntry(null);
                          setCancellingEntry(entry);
                          setCancelReason('');
                        }}
                      >
                        <Ban className="size-4" />
                        Cancelar cobrança
                      </Button>
                    )}

                    {canReverse && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-11 text-destructive hover:text-destructive"
                        onClick={() => {
                          setActionError(null);
                          setCancellingEntry(null);
                          setReversingEntry(entry);
                          setReverseReason('');
                          setReopenCharge(entry.type === 'rateio');
                        }}
                      >
                        <RotateCcw className="size-4" />
                        Estornar
                      </Button>
                    )}

                    {entry.direction === 'debit' && entry.status !== 'cancelled' && (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="min-h-11"
                          onClick={() => void copyText(entry.id, whatsappMsg)}
                        >
                          {copiedId === entry.id ? (
                            <Check className="size-4 text-emerald-600" />
                          ) : (
                            <Copy className="size-4" />
                          )}
                          {copiedId === entry.id ? 'Copiado!' : 'Copiar cobrança'}
                        </Button>
                        <Button asChild variant="ghost" size="sm" className="min-h-11">
                          <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
                            <MessageCircle className="size-4" />
                            WhatsApp
                          </a>
                        </Button>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <AttachmentLightbox
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />
    </div>
  );
}
