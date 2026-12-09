import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CalendarRange,
  ChevronRight,
  Lock,
  LockOpen,
  Plus,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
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
  formatCurrencyBrl,
  formatDatePtBr,
  formatM3,
  formatRatePerM3,
} from '@/domain';
import { useAuth } from '@/features/auth/auth-context';
import { createPeriod, fetchPeriods } from './periodsService';

const createPeriodSchema = z.object({
  periodId: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Informe o mês no formato AAAA-MM (ex.: 2026-12).'),
  kind: z.enum(['regular', 'baseline']),
  dueDate: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

type CreatePeriodFormValues = z.infer<typeof createPeriodSchema>;

function getNextMonthDefault(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function PeriodsPage() {
  const queryClient = useQueryClient();
  const { isAdmin } = useAuth();

  const [showCreate, setShowCreate] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const { data: periods, isLoading, error } = useQuery({
    queryKey: ['periods-list'],
    queryFn: fetchPeriods,
  });

  const form = useForm<CreatePeriodFormValues>({
    resolver: zodResolver(createPeriodSchema),
    defaultValues: {
      periodId: getNextMonthDefault(),
      kind: 'regular',
      dueDate: '',
      notes: '',
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreatePeriodFormValues) =>
      createPeriod({
        periodId: values.periodId,
        kind: values.kind,
        dueDate: values.dueDate || undefined,
        notes: values.notes || null,
      }),
    onSuccess: () => {
      setFormError(null);
      setShowCreate(false);
      form.reset({
        periodId: getNextMonthDefault(),
        kind: 'regular',
        dueDate: '',
        notes: '',
      });
      void queryClient.invalidateQueries({ queryKey: ['periods-list'] });
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Erro ao criar período.');
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Períodos Mensais</h1>
          <p className="text-sm text-muted-foreground">
            Custos, leituras de hidrômetros, rateio proporcional e controle de travas.
          </p>
        </div>

        {isAdmin && (
          <Button type="button" onClick={() => setShowCreate((v) => !v)}>
            {showCreate ? <X className="size-4" /> : <Plus className="size-4" />}
            {showCreate ? 'Fechar' : 'Novo período'}
          </Button>
        )}
      </div>

      {isAdmin && showCreate && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle>Abrir novo período mensal</CardTitle>
            <CardDescription>
              Se o vencimento ficar vazio, será calculado automaticamente usando o prazo padrão
              configurado (35 dias).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={form.handleSubmit((v) => createMutation.mutate(v))}
              className="grid grid-cols-1 gap-4 sm:grid-cols-2"
              noValidate
            >
              <div className="space-y-1.5">
                <Label htmlFor="period-id" required>
                  Mês de referência (AAAA-MM)
                </Label>
                <Input
                  id="period-id"
                  type="month"
                  required
                  {...form.register('periodId')}
                />
                {form.formState.errors.periodId && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.periodId.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="period-kind" required>
                  Tipo de período
                </Label>
                <Select
                  value={form.watch('kind')}
                  onValueChange={(value) =>
                    form.setValue('kind', value as 'regular' | 'baseline', {
                      shouldValidate: true,
                    })
                  }
                >
                  <SelectTrigger id="period-kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="regular">Regular (com rateio)</SelectItem>
                    <SelectItem value="baseline">Marco zero / Baseline (sem rateio)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="period-due">Vencimento (opcional)</Label>
                <Input id="period-due" type="date" {...form.register('dueDate')} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="period-notes">Observações (opcional)</Label>
                <Input id="period-notes" placeholder="Ex.: Referente à fatura de dezembro" {...form.register('notes')} />
              </div>

              {formError && (
                <p className="text-sm text-destructive sm:col-span-2">{formError}</p>
              )}

              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Criando...' : 'Criar período'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error instanceof Error ? error.message : 'Erro ao carregar períodos.'}</span>
        </div>
      )}

      {isLoading ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Carregando períodos...
          </CardContent>
        </Card>
      ) : (periods?.length ?? 0) === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground">
            <CalendarRange className="size-8 opacity-40" />
            <p>Nenhum período cadastrado ainda.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {(periods ?? []).map((period) => {
            const rateReais =
              period.total_consumption_liters > 0
                ? (period.total_cost_cents * 10) / period.total_consumption_liters
                : 0;

            return (
              <Link key={period.id} to={`/periodos/${period.id}`} className="block">
                <Card className="transition-colors hover:border-primary/50">
                  <CardContent className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-base font-bold text-foreground">{period.label}</p>
                        {period.kind === 'baseline' && (
                          <Badge variant="outline">Marco zero</Badge>
                        )}
                        {period.accounting_locked ? (
                          <Badge variant="secondary">
                            <Lock className="mr-1 size-3" />
                            Totalmente fechado
                          </Badge>
                        ) : period.readings_locked ? (
                          <Badge variant="warning">
                            <Lock className="mr-1 size-3" />
                            Leituras fechadas • Contas abertas
                          </Badge>
                        ) : (
                          <Badge variant="success">
                            <LockOpen className="mr-1 size-3" />
                            Aberto
                          </Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                        <span>
                          Custo:{' '}
                          <strong className="text-foreground">
                            {formatCurrencyBrl(period.total_cost_cents)}
                          </strong>
                        </span>
                        <span>
                          Consumo:{' '}
                          <strong className="text-foreground">
                            {formatM3(period.total_consumption_liters)}
                          </strong>
                        </span>
                        {period.kind === 'regular' && (
                          <span>
                            Tarifa:{' '}
                            <strong className="text-foreground">
                              {formatRatePerM3(rateReais)}
                            </strong>
                          </span>
                        )}
                        <span>Venc.: {formatDatePtBr(period.due_date)}</span>
                      </div>
                    </div>

                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
