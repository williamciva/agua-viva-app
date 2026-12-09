import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Droplets,
  Home,
  Receipt,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  calculateLedgerSummary,
  calculateRatePerM3,
  calculateRemainingCents,
  centsToReais,
  computeLedgerStatus,
  formatCurrencyBrl,
  formatDatePtBr,
  formatM3,
  formatRateCentsPerM3,
  formatRatePerM3,
  getCostCategoryLabel,
  getLedgerStatusLabel,
  litersToM3,
  type CostCategory,
} from '@/domain';
import { useAuth } from '@/features/auth/auth-context';
import { useTheme } from '@/features/theme/theme-context';
import { fetchDashboardData, type DashboardPeriodRow } from './dashboardService';

const CATEGORY_COLORS: Readonly<Record<CostCategory, string>> = {
  electricity: '#0369a1',
  maintenance: '#d97706',
  operational: '#0d9488',
  other: '#64748b',
};

function shortMonthLabel(periodId: string): string {
  const [year, month] = periodId.split('-');
  const names = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const idx = Number(month) - 1;
  return `${names[idx] ?? month}/${(year ?? '').slice(2)}`;
}

function calcVariationPercent(current: number, previous: number): number | null {
  if (previous <= 0) {
    return null;
  }
  return ((current - previous) / previous) * 100;
}

type TooltipRawValue = number | string | readonly (number | string)[] | undefined;
type TooltipRawName = number | string | undefined;

function toNumericTooltipValue(value: TooltipRawValue): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return Number(value);
  if (Array.isArray(value) && value.length > 0) return Number(value[0]);
  return 0;
}

export function DashboardPage() {
  const { linkedMemberIds } = useAuth();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const gridStroke = isDark ? '#334155' : '#e2e8f0';
  const axisTickColor = isDark ? '#94a3b8' : '#475569';
  const tooltipStyle = isDark
    ? { backgroundColor: '#0f172a', borderColor: '#334155', color: '#f1f5f9', borderRadius: '0.5rem' }
    : { backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '0.5rem' };
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard-data'],
    queryFn: fetchDashboardData,
  });

  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('latest');

  const regularPeriods = useMemo(
    () => (data?.periods ?? []).filter((p) => p.kind === 'regular'),
    [data?.periods],
  );

  const resolvedPeriodId = useMemo(() => {
    if (selectedPeriodId !== 'latest') {
      return selectedPeriodId;
    }
    const latestRegular = regularPeriods[regularPeriods.length - 1];
    return latestRegular?.id ?? data?.periods[data.periods.length - 1]?.id ?? 'all';
  }, [selectedPeriodId, regularPeriods, data?.periods]);

  const isAccumulatedView = resolvedPeriodId === 'all';

  const selectedPeriod: DashboardPeriodRow | null = useMemo(
    () =>
      isAccumulatedView
        ? null
        : ((data?.periods ?? []).find((p) => p.id === resolvedPeriodId) ?? null),
    [isAccumulatedView, data?.periods, resolvedPeriodId],
  );

  const previousPeriod: DashboardPeriodRow | null = useMemo(() => {
    if (!selectedPeriod || !data) return null;
    const idx = data.periods.findIndex((p) => p.id === selectedPeriod.id);
    if (idx <= 0) return null;
    return data.periods[idx - 1] ?? null;
  }, [selectedPeriod, data]);

  const membersById = useMemo(
    () => new Map((data?.members ?? []).map((m) => [m.id, m])),
    [data?.members],
  );

  // Scoped metrics (selected period or accumulated)
  const scopedMetrics = useMemo(() => {
    if (!data) {
      return {
        costCents: 0,
        consumptionLiters: 0,
        prevCostCents: 0,
        prevConsumptionLiters: 0,
        rate: calculateRatePerM3(0, 0),
        ledgerSummary: calculateLedgerSummary([], todayIso),
      };
    }

    const filteredCosts = isAccumulatedView
      ? data.costs
      : data.costs.filter((c) => c.period_id === resolvedPeriodId);

    const filteredReadings = isAccumulatedView
      ? data.readings
      : data.readings.filter((r) => r.period_id === resolvedPeriodId);

    const filteredLedger = isAccumulatedView
      ? data.ledgerEntries
      : data.ledgerEntries.filter((e) => e.period_id === resolvedPeriodId);

    const costCents = filteredCosts.reduce((acc, c) => acc + c.amount_cents, 0);
    const consumptionLiters = filteredReadings.reduce((acc, r) => acc + r.consumption_liters, 0);

    const prevCostCents = previousPeriod?.total_cost_cents ?? 0;
    const prevConsumptionLiters = previousPeriod?.total_consumption_liters ?? 0;

    return {
      costCents,
      consumptionLiters,
      prevCostCents,
      prevConsumptionLiters,
      rate: calculateRatePerM3(costCents, consumptionLiters),
      ledgerSummary: calculateLedgerSummary(
        filteredLedger.map((e) => ({
          direction: e.direction,
          amountCents: e.amount_cents,
          paidCents: e.paid_cents,
          dueDate: e.due_date,
          status: e.status,
        })),
        todayIso,
      ),
    };
  }, [data, isAccumulatedView, resolvedPeriodId, previousPeriod, todayIso]);

  // "Minhas Unidades" cards for linked members
  const myUnitsSummary = useMemo(() => {
    if (!data || linkedMemberIds.length === 0) {
      return [];
    }
    const targetPeriodId =
      selectedPeriod?.id ?? regularPeriods[regularPeriods.length - 1]?.id ?? null;

    return linkedMemberIds.map((memberId) => {
      const member = membersById.get(memberId);
      const reading = targetPeriodId
        ? data.readings.find((r) => r.period_id === targetPeriodId && r.member_id === memberId)
        : undefined;
      const entry = targetPeriodId
        ? data.ledgerEntries.find(
            (e) =>
              e.period_id === targetPeriodId &&
              e.member_id === memberId &&
              e.type === 'rateio' &&
              e.status !== 'cancelled',
          )
        : undefined;

      const status = entry
        ? computeLedgerStatus(
            {
              direction: entry.direction,
              amountCents: entry.amount_cents,
              paidCents: entry.paid_cents,
              dueDate: entry.due_date,
              status: entry.status,
            },
            todayIso,
          )
        : null;

      return {
        memberId,
        memberName: member?.name ?? memberId,
        periodLabel: selectedPeriod?.label ?? regularPeriods[regularPeriods.length - 1]?.label ?? '',
        consumptionLiters: reading?.consumption_liters ?? 0,
        amountCents: entry?.amount_cents ?? 0,
        remainingCents: entry ? calculateRemainingCents(entry.amount_cents, entry.paid_cents) : 0,
        status,
      };
    });
  }, [data, linkedMemberIds, membersById, selectedPeriod, regularPeriods, todayIso]);

  // Chart 1 & 2: Monthly Costs, Rate & Consumption Evolution
  const monthlySeries = useMemo(() => {
    if (!data) return [];
    return data.periods.map((p) => {
      const rate = calculateRatePerM3(p.total_cost_cents, p.total_consumption_liters);
      return {
        periodId: p.id,
        label: shortMonthLabel(p.id),
        costReais: Number(centsToReais(p.total_cost_cents).toFixed(2)),
        consumptionM3: Number(litersToM3(p.total_consumption_liters).toFixed(3)),
        rateReais: Number(rate.ratePerM3Reais.toFixed(4)),
      };
    });
  }, [data]);

  // Chart 3: Cost Composition by Category
  const costCategorySeries = useMemo(() => {
    if (!data) return [];
    const scoped = isAccumulatedView
      ? data.costs
      : data.costs.filter((c) => c.period_id === resolvedPeriodId);

    const totals = new Map<CostCategory, number>();
    for (const c of scoped) {
      totals.set(c.category, (totals.get(c.category) ?? 0) + c.amount_cents);
    }

    return Array.from(totals.entries())
      .filter(([, cents]) => cents > 0)
      .map(([category, cents]) => ({
        category,
        name: getCostCategoryLabel(category),
        value: Number(centsToReais(cents).toFixed(2)),
        cents,
        color: CATEGORY_COLORS[category],
      }));
  }, [data, isAccumulatedView, resolvedPeriodId]);

  // Chart 4: Consumption & Charge per Member (sorted descending)
  const memberConsumptionSeries = useMemo(() => {
    if (!data) return [];
    const scopedReadings = isAccumulatedView
      ? data.readings
      : data.readings.filter((r) => r.period_id === resolvedPeriodId);
    const scopedEntries = isAccumulatedView
      ? data.ledgerEntries
      : data.ledgerEntries.filter((e) => e.period_id === resolvedPeriodId);

    const litersByMember = new Map<string, number>();
    for (const r of scopedReadings) {
      litersByMember.set(r.member_id, (litersByMember.get(r.member_id) ?? 0) + r.consumption_liters);
    }

    const chargeByMember = new Map<string, number>();
    for (const e of scopedEntries) {
      if (e.status === 'cancelled' || e.direction === 'credit') continue;
      chargeByMember.set(e.member_id, (chargeByMember.get(e.member_id) ?? 0) + e.amount_cents);
    }

    return Array.from(litersByMember.entries())
      .map(([memberId, liters]) => ({
        memberId,
        name: membersById.get(memberId)?.name ?? memberId,
        consumptionM3: Number(litersToM3(liters).toFixed(3)),
        chargeReais: Number(centsToReais(chargeByMember.get(memberId) ?? 0).toFixed(2)),
      }))
      .filter((row) => row.consumptionM3 > 0 || row.chargeReais > 0)
      .sort((a, b) => b.consumptionM3 - a.consumptionM3);
  }, [data, isAccumulatedView, resolvedPeriodId, membersById]);

  // Chart 5: Financial Status per Period (Paid vs Open/Overdue)
  const financialByPeriodSeries = useMemo(() => {
    if (!data) return [];
    return regularPeriods.map((p) => {
      const entries = data.ledgerEntries.filter((e) => e.period_id === p.id);
      const summary = calculateLedgerSummary(
        entries.map((e) => ({
          direction: e.direction,
          amountCents: e.amount_cents,
          paidCents: e.paid_cents,
          dueDate: e.due_date,
          status: e.status,
        })),
        todayIso,
      );
      return {
        label: shortMonthLabel(p.id),
        paidReais: Number(centsToReais(summary.totalPaidCents).toFixed(2)),
        openReais: Number(centsToReais(summary.totalOpenCents - summary.totalOverdueCents).toFixed(2)),
        overdueReais: Number(centsToReais(summary.totalOverdueCents).toFixed(2)),
      };
    });
  }, [data, regularPeriods, todayIso]);

  // Quick list of open/overdue charges
  const openChargesList = useMemo(() => {
    if (!data) return [];
    return data.ledgerEntries
      .filter((e) => {
        if (!isAccumulatedView && e.period_id !== resolvedPeriodId) return false;
        if (e.status === 'cancelled' || e.direction === 'credit') return false;
        return e.paid_cents < e.amount_cents;
      })
      .map((e) => ({
        entry: e,
        memberName: membersById.get(e.member_id)?.name ?? e.member_id,
        remainingCents: calculateRemainingCents(e.amount_cents, e.paid_cents),
        status: computeLedgerStatus(
          {
            direction: e.direction,
            amountCents: e.amount_cents,
            paidCents: e.paid_cents,
            dueDate: e.due_date,
            status: e.status,
          },
          todayIso,
        ),
      }))
      .sort((a, b) => b.remainingCents - a.remainingCents)
      .slice(0, 8);
  }, [data, isAccumulatedView, resolvedPeriodId, membersById, todayIso]);

  const costVar = !isAccumulatedView
    ? calcVariationPercent(scopedMetrics.costCents, scopedMetrics.prevCostCents)
    : null;
  const consVar = !isAccumulatedView
    ? calcVariationPercent(scopedMetrics.consumptionLiters, scopedMetrics.prevConsumptionLiters)
    : null;

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          Carregando painel analítico...
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
      >
        <AlertCircle className="mt-0.5 size-4 shrink-0" />
        <span>{error instanceof Error ? error.message : 'Erro ao carregar Dashboard.'}</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Period Selector */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Resumo mensal de custos, consumo e arrecadação.
          </p>
        </div>

        <div className="w-full sm:w-64">
          <Select value={resolvedPeriodId} onValueChange={setSelectedPeriodId}>
            <SelectTrigger aria-label="Selecionar período do Dashboard">
              <SelectValue placeholder="Selecionar período" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Visão Acumulada (Todos)</SelectItem>
              {[...(data?.periods ?? [])].reverse().map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Minhas Unidades Highlight Card */}
      {myUnitsSummary.length > 0 && (
        <Card className="border-primary/40 bg-secondary/30">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Home className="size-4 text-primary" />
              Minhas Unidades
            </CardTitle>
            <CardDescription>
              Resumo rápido das unidades vinculadas à sua conta
              {myUnitsSummary[0]?.periodLabel ? ` (${myUnitsSummary[0].periodLabel})` : ''}.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {myUnitsSummary.map((unit) => (
              <Link key={unit.memberId} to={`/socios/${unit.memberId}`} className="block">
                <div className="rounded-xl border border-border bg-card p-3.5 transition-colors hover:border-primary/50">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-semibold text-foreground">{unit.memberName}</p>
                    {unit.status ? (
                      <Badge
                        variant={
                          unit.status === 'paid'
                            ? 'success'
                            : unit.status === 'overdue'
                              ? 'destructive'
                              : unit.status === 'partial'
                                ? 'warning'
                                : 'secondary'
                        }
                      >
                        {getLedgerStatusLabel(unit.status)}
                      </Badge>
                    ) : (
                      <Badge variant="outline">Isento</Badge>
                    )}
                  </div>
                  <div className="mt-2 flex items-baseline justify-between text-xs text-muted-foreground">
                    <span>Consumo: {formatM3(unit.consumptionLiters)}</span>
                    <span className="text-sm font-bold text-foreground">
                      {formatCurrencyBrl(unit.amountCents)}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}

      {/* 4 KPI Cards (2x2 mobile, 4x1 desktop) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{isAccumulatedView ? 'Custo Acumulado' : 'Custo Total'}</span>
              <Receipt className="size-4 text-primary" />
            </div>
            <p className="mt-1.5 text-lg font-bold sm:text-xl">
              {formatCurrencyBrl(scopedMetrics.costCents)}
            </p>
            {costVar !== null && (
              <p
                className={`mt-1 inline-flex items-center text-[11px] font-medium ${
                  costVar > 0 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {costVar > 0 ? (
                  <ArrowUpRight className="size-3.5" />
                ) : (
                  <ArrowDownRight className="size-3.5" />
                )}
                {Math.abs(costVar).toFixed(1)}% vs. mês anterior
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Consumo Total</span>
              <Droplets className="size-4 text-primary" />
            </div>
            <p className="mt-1.5 text-lg font-bold sm:text-xl">
              {formatM3(scopedMetrics.consumptionLiters)}
            </p>
            {consVar !== null && (
              <p className="mt-1 inline-flex items-center text-[11px] font-medium text-muted-foreground">
                {consVar > 0 ? (
                  <ArrowUpRight className="size-3.5" />
                ) : (
                  <ArrowDownRight className="size-3.5" />
                )}
                {Math.abs(consVar).toFixed(1)}% vs. mês anterior
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Tarifa Média</span>
              <TrendingUp className="size-4 text-primary" />
            </div>
            <p className="mt-1.5 text-lg font-bold sm:text-xl">
              {formatRatePerM3(scopedMetrics.rate.ratePerM3Reais)}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {formatRateCentsPerM3(scopedMetrics.rate.ratePerM3Reais)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Arrecadação</span>
              <Wallet className="size-4 text-emerald-600" />
            </div>
            <p className="mt-1.5 text-lg font-bold text-emerald-700 sm:text-xl">
              {formatCurrencyBrl(scopedMetrics.ledgerSummary.totalPaidCents)}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {scopedMetrics.ledgerSummary.collectionRatePercent.toFixed(0)}% quitado •{' '}
              <span className="text-amber-700">
                {formatCurrencyBrl(scopedMetrics.ledgerSummary.totalOpenCents)} aberto
              </span>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts Grid Row 1 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Chart 1: Evolution of Costs (Bar) & Rate R$/m³ (Line) */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Evolução de Custos e Tarifa (R$/m³)</CardTitle>
            <CardDescription>Custo total mensal em barras e tarifa unitária em linha.</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthlySeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: axisTickColor }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11, fill: axisTickColor }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: axisTickColor }} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: TooltipRawValue, name: TooltipRawName) => {
                    const num = toNumericTooltipValue(value);
                    const label = String(name ?? '');
                    if (label === 'Tarifa (R$/m³)') {
                      return [formatRatePerM3(num), label];
                    }
                    return [formatCurrencyBrl(Math.round(num * 100)), label];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  yAxisId="left"
                  dataKey="costReais"
                  name="Custo Total (R$)"
                  fill="#0369a1"
                  radius={[6, 6, 0, 0]}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="rateReais"
                  name="Tarifa (R$/m³)"
                  stroke="#d97706"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Chart 2: Total Consumption Evolution (m³) */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Evolução do Consumo Total (m³)</CardTitle>
            <CardDescription>Volume total mensal somando os consumos individuais válidos.</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlySeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: axisTickColor }} />
                <YAxis tick={{ fontSize: 11, fill: axisTickColor }} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: TooltipRawValue) => [
                    `${toNumericTooltipValue(value).toFixed(3).replace('.', ',')} m³`,
                    'Consumo Total',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="consumptionM3"
                  name="Consumo (m³)"
                  stroke="#0284c7"
                  fill="#bae6fd"
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Charts Grid Row 2 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Chart 3: Cost Composition by Category */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Composição de Custos por Categoria</CardTitle>
            <CardDescription>
              {isAccumulatedView
                ? 'Distribuição acumulada por categoria.'
                : `Distribuição em ${selectedPeriod?.label ?? ''}.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {costCategorySeries.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                Sem custos registrados para o recorte selecionado.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={costCategorySeries}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={2}
                  >
                    {costCategorySeries.map((entry) => (
                      <Cell key={entry.category} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: TooltipRawValue, name: TooltipRawName) => [
                      formatCurrencyBrl(Math.round(toNumericTooltipValue(value) * 100)),
                      String(name ?? ''),
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Chart 5: Financial Status by Period */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Status Financeiro por Período</CardTitle>
            <CardDescription>Arrecadado vs. Em aberto e Vencido em cada mês.</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={financialByPeriodSeries}
                margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: axisTickColor }} />
                <YAxis tick={{ fontSize: 11, fill: axisTickColor }} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: TooltipRawValue, name: TooltipRawName) => [
                    formatCurrencyBrl(Math.round(toNumericTooltipValue(value) * 100)),
                    String(name ?? ''),
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="paidReais" stackId="fin" name="Arrecadado (R$)" fill="#059669" />
                <Bar dataKey="openReais" stackId="fin" name="Em aberto (R$)" fill="#d97706" />
                <Bar
                  dataKey="overdueReais"
                  stackId="fin"
                  name="Vencido (R$)"
                  fill="#dc2626"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Chart 4: Consumption & Apportionment by Member (Horizontal Bars) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Consumo por Sócio (m³)</CardTitle>
          <CardDescription>
            Ordenado do maior ao menor consumo
            {selectedPeriod ? ` em ${selectedPeriod.label}` : ' no acumulado'}.
          </CardDescription>
        </CardHeader>
        <CardContent
          style={{ height: `${Math.max(240, memberConsumptionSeries.length * 34)}px` }}
        >
          {memberConsumptionSeries.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              Sem consumo registrado neste recorte.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={memberConsumptionSeries}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 20, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis type="number" tick={{ fontSize: 11, fill: axisTickColor }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={118}
                  tick={{ fontSize: 11, fill: axisTickColor }}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: TooltipRawValue) => [
                    `${toNumericTooltipValue(value).toFixed(3).replace('.', ',')} m³`,
                    'Consumo',
                  ]}
                />
                <Bar dataKey="consumptionM3" name="Consumo (m³)" fill="#0369a1" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Quick Pending / Overdue Charges List */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">Cobranças Pendentes / Vencidas</CardTitle>
            <CardDescription>Acompanhamento rápido de pendências em aberto.</CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/contabilidade">Ver Contabilidade</Link>
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {openChargesList.length === 0 ? (
            <p className="text-sm text-emerald-700 font-medium">
              Nenhuma cobrança em aberto neste recorte.
            </p>
          ) : (
            openChargesList.map(({ entry, memberName, remainingCents, status }) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-medium">{memberName}</span>
                    <Badge
                      variant={
                        status === 'overdue'
                          ? 'destructive'
                          : status === 'partial'
                            ? 'warning'
                            : 'secondary'
                      }
                    >
                      {getLedgerStatusLabel(status)}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Vencimento: {formatDatePtBr(entry.due_date)}
                  </p>
                </div>
                <p className="font-bold">{formatCurrencyBrl(remainingCents)}</p>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
