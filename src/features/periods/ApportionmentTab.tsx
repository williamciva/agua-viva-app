import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Lock,
  LockOpen,
  ShieldAlert,
} from 'lucide-react';
import { useMemo, useState } from 'react';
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
  calculateApportionment,
  formatCurrencyBrl,
  formatM3,
  formatRateCentsPerM3,
  formatRatePerM3,
  validateManualEntryReason,
} from '@/domain';
import { useAuth } from '@/features/auth/auth-context';
import {
  closePeriodReadingsRpc,
  unlockPeriodReadingsRpc,
  type CostRow,
  type MemberRow,
  type PeriodRow,
  type ReadingRow,
} from './periodsService';

interface ApportionmentTabProps {
  readonly period: PeriodRow;
  readonly members: readonly MemberRow[];
  readonly costs: readonly CostRow[];
  readonly readings: readonly ReadingRow[];
}

export function ApportionmentTab({
  period,
  members,
  costs,
  readings,
}: ApportionmentTabProps) {
  const queryClient = useQueryClient();
  const { isAdmin, isSuperAdmin } = useAuth();

  const [showUnlockForm, setShowUnlockForm] = useState(false);
  const [unlockReason, setUnlockReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) {
      map.set(m.id, m.name);
    }
    return map;
  }, [members]);

  const totalCostCents = useMemo(
    () => costs.reduce((acc, c) => acc + c.amount_cents, 0),
    [costs],
  );

  const apportionment = useMemo(() => {
    const inputs = readings.map((r) => ({
      memberId: r.member_id,
      consumptionLiters: r.consumption_liters,
    }));
    return calculateApportionment(totalCostCents, inputs);
  }, [totalCostCents, readings]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['period-detail', period.id] });
    void queryClient.invalidateQueries({ queryKey: ['periods-list'] });
    void queryClient.invalidateQueries({ queryKey: ['ledger-workspace'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard-data'] });
    void queryClient.invalidateQueries({ queryKey: ['members-summary'] });
  };

  const closeMutation = useMutation({
    mutationFn: () =>
      closePeriodReadingsRpc({
        periodId: period.id,
        totalCostCents,
        totalConsumptionLiters: apportionment.totalConsumptionLiters,
        ratePerM3Cents: apportionment.rate.ratePerM3Cents,
        charges:
          period.kind === 'baseline'
            ? []
            : apportionment.items
                .filter((i) => i.shouldCreateLedgerEntry)
                .map((i) => ({
                  member_id: i.memberId,
                  charge_cents: i.chargeCents,
                })),
      }),
    onSuccess: () => {
      setActionError(null);
      invalidate();
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Erro ao fechar leituras.');
    },
  });

  const unlockMutation = useMutation({
    mutationFn: async () => {
      const check = validateManualEntryReason(unlockReason);
      if (!check.valid) {
        throw new Error(check.error ?? 'Justificativa obrigatória.');
      }
      await unlockPeriodReadingsRpc({ periodId: period.id, reason: unlockReason });
    },
    onSuccess: () => {
      setActionError(null);
      setUnlockReason('');
      setShowUnlockForm(false);
      invalidate();
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Erro ao destravar leituras.');
    },
  });

  const sortedItems = useMemo(
    () =>
      [...apportionment.items].sort((a, b) => {
        if (b.consumptionLiters !== a.consumptionLiters) {
          return b.consumptionLiters - a.consumptionLiters;
        }
        return (memberNameById.get(a.memberId) ?? a.memberId).localeCompare(
          memberNameById.get(b.memberId) ?? b.memberId,
          'pt-BR',
        );
      }),
    [apportionment.items, memberNameById],
  );

  return (
    <div className="space-y-4">
      {/* KPI summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Custo Total</p>
            <p className="mt-1 text-lg font-bold">{formatCurrencyBrl(totalCostCents)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Consumo Total</p>
            <p className="mt-1 text-lg font-bold">
              {formatM3(apportionment.totalConsumptionLiters)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Tarifa Unitária</p>
            <p className="mt-1 text-lg font-bold">
              {formatRatePerM3(apportionment.rate.ratePerM3Reais)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {formatRateCentsPerM3(apportionment.rate.ratePerM3Reais)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total Distribuído</p>
            <p className="mt-1 text-lg font-bold text-emerald-700">
              {formatCurrencyBrl(
                period.kind === 'baseline' ? 0 : apportionment.totalDistributedCents,
              )}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {period.kind === 'baseline' ? 'Período marco zero' : 'Método dos Maiores Restos'}
            </p>
          </CardContent>
        </Card>
      </div>

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Lock / Unlock Controls */}
      {!period.readings_locked && isAdmin && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="text-base">Fechar Leituras e Gerar Rateio</CardTitle>
            <CardDescription>
              {period.kind === 'baseline'
                ? 'Este período é marco zero (baseline): fechar as leituras trava os dados sem gerar cobranças.'
                : 'Ao fechar, custos e leituras ficam travados e os lançamentos de rateio são gerados atomicamente na Contabilidade.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              type="button"
              disabled={closeMutation.isPending}
              onClick={() => closeMutation.mutate()}
            >
              <Lock className="size-4" />
              {closeMutation.isPending
                ? 'Fechando período...'
                : period.kind === 'baseline'
                  ? 'Fechar Leituras (Marco Zero)'
                  : 'Fechar Leituras e Gerar Rateio'}
            </Button>
          </CardContent>
        </Card>
      )}

      {period.readings_locked && (
        <Card>
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-sm">
              <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />
              <div>
                <p className="font-semibold">Leituras fechadas e rateio consolidado</p>
                <p className="text-xs text-muted-foreground">
                  {period.accounting_locked
                    ? 'A contabilidade também está fechada. Para destravar leituras, destrave primeiro a contabilidade.'
                    : 'Apenas Super Admin pode destravar as leituras mediante justificativa registrada em auditoria.'}
                </p>
              </div>
            </div>

            {isSuperAdmin && !period.accounting_locked && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowUnlockForm((v) => !v)}
              >
                <LockOpen className="size-4" />
                Destravar Leituras
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {showUnlockForm && isSuperAdmin && !period.accounting_locked && (
        <Card className="border-amber-300">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-amber-900">
              <ShieldAlert className="size-5" />
              Destravar Leituras (Super Admin)
            </CardTitle>
            <CardDescription>
              Ação registrada permanentemente em <code>audit_logs</code>. Só é permitida se não
              houver pagamentos confirmados nos rateios deste período.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="unlock-reason" required>
                Justificativa (mín. 5 caracteres)
              </Label>
              <Input
                id="unlock-reason"
                required
                value={unlockReason}
                onChange={(e) => setUnlockReason(e.target.value)}
                placeholder="Ex.: Correção de leitura digitada incorretamente"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowUnlockForm(false)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={unlockMutation.isPending}
                onClick={() => unlockMutation.mutate()}
              >
                {unlockMutation.isPending ? 'Destravando...' : 'Confirmar destravamento'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Breakdown list */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Rateio por Sócio</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {sortedItems.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Lance as leituras na aba anterior para visualizar a prévia do rateio.
            </p>
          ) : (
            sortedItems.map((item) => (
              <div
                key={item.memberId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2.5 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">
                    {memberNameById.get(item.memberId) ?? item.memberId}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Consumo: {formatM3(item.consumptionLiters)} ({item.sharePercent.toFixed(1)}%)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {item.consumptionLiters === 0 && <Badge variant="outline">Isento</Badge>}
                  <p className="font-bold">
                    {formatCurrencyBrl(period.kind === 'baseline' ? 0 : item.chargeCents)}
                  </p>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
