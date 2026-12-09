import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Edit3,
  Gauge,
  Receipt,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useParams } from 'react-router-dom';
import { z } from 'zod';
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
import { Dialog } from '@/components/ui/dialog';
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
  calculateRemainingCents,
  computeLedgerStatus,
  formatCurrencyBrl,
  formatDatePtBr,
  formatM3,
  formatPeriodLabel,
  getLedgerEntryTypeLabel,
  getLedgerStatusLabel,
  getMemberTypeLabel,
} from '@/domain';
import { useAuth } from '@/features/auth/auth-context';
import type { AttachmentRecord } from '@/services/attachments';
import { fetchMemberDetail, updateMember } from './membersService';

const editSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome.'),
  type: z.enum(['residential', 'community']),
  phone: z.string().trim().optional(),
  active: z.boolean(),
  notes: z.string().trim().optional(),
});

type EditFormValues = z.infer<typeof editSchema>;

export function MemberDetailPage() {
  const { memberId } = useParams<{ memberId: string }>();
  const queryClient = useQueryClient();
  const { isAdmin } = useAuth();

  const [editing, setEditing] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<AttachmentRecord | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const { data, isLoading, error } = useQuery({
    queryKey: ['member-detail', memberId],
    queryFn: () => fetchMemberDetail(memberId!),
    enabled: Boolean(memberId),
  });

  const form = useForm<EditFormValues>({
    resolver: zodResolver(editSchema),
  });

  const updateMutation = useMutation({
    mutationFn: (values: EditFormValues) =>
      updateMember(memberId!, {
        name: values.name,
        type: values.type,
        phone: values.phone ?? null,
        active: values.active,
        notes: values.notes ?? null,
      }),
    onSuccess: () => {
      setSaveError(null);
      setEditing(false);
      void queryClient.invalidateQueries({ queryKey: ['member-detail', memberId] });
      void queryClient.invalidateQueries({ queryKey: ['members-summary'] });
    },
    onError: (err) => {
      setSaveError(err instanceof Error ? err.message : 'Erro ao salvar.');
    },
  });

  const openEdit = () => {
    if (!data) return;
    form.reset({
      name: data.member.name,
      type: data.member.type,
      phone: data.member.phone ?? '',
      active: data.member.active,
      notes: data.member.notes ?? '',
    });
    setEditing(true);
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          Carregando histórico do sócio...
        </CardContent>
      </Card>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Button asChild variant="outline" size="sm">
          <Link to="/socios">
            <ArrowLeft className="size-4" />
            Voltar para Sócios
          </Link>
        </Button>
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error instanceof Error ? error.message : 'Sócio não encontrado.'}</span>
        </div>
      </div>
    );
  }

  const maxConsumption = Math.max(1, ...data.readings.map((r) => r.consumption_liters));

  const memberEntryIds = new Set(data.ledgerEntries.map((e) => e.id));
  const reversalsByRelatedId = new Map<string, (typeof data.ledgerEntries)[number][]>();
  for (const e of data.ledgerEntries) {
    if (e.type === 'reversal' && e.related_entry_id) {
      const list = reversalsByRelatedId.get(e.related_entry_id) ?? [];
      list.push(e);
      reversalsByRelatedId.set(e.related_entry_id, list);
    }
  }
  const visibleLedgerEntries = data.ledgerEntries.filter(
    (e) => !(e.type === 'reversal' && e.related_entry_id && memberEntryIds.has(e.related_entry_id)),
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="icon" aria-label="Voltar para sócios">
            <Link to="/socios">
              <ArrowLeft className="size-4" />
            </Link>
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{data.member.name}</h1>
              <Badge variant="outline">{getMemberTypeLabel(data.member.type)}</Badge>
              <Badge variant={data.member.active ? 'success' : 'warning'}>
                {data.member.active ? 'Ativo' : 'Inativo'}
              </Badge>
            </div>
            {data.member.phone && (
              <p className="text-xs text-muted-foreground">WhatsApp: {data.member.phone}</p>
            )}
          </div>
        </div>

        {isAdmin && (
          <Button type="button" variant="outline" onClick={openEdit}>
            <Edit3 className="size-4" />
            Editar cadastro
          </Button>
        )}
      </div>

      <Dialog
        open={editing && isAdmin}
        onClose={() => setEditing(false)}
        title={`Editar sócio — ${data.member.name}`}
      >
        <form
          onSubmit={form.handleSubmit((v) => updateMutation.mutate(v))}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          noValidate
        >
          <div className="space-y-1.5">
            <Label htmlFor="edit-name" required>
              Nome
            </Label>
            <Input id="edit-name" required {...form.register('name')} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-type" required>
              Tipo
            </Label>
            <Select
              value={form.watch('type')}
              onValueChange={(value) =>
                form.setValue('type', value as 'residential' | 'community', {
                  shouldValidate: true,
                })
              }
            >
              <SelectTrigger id="edit-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="residential">Residencial</SelectItem>
                <SelectItem value="community">Comunitária</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-phone">WhatsApp</Label>
            <Input id="edit-phone" type="tel" {...form.register('phone')} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-notes">Observações</Label>
            <Input id="edit-notes" {...form.register('notes')} />
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm font-medium sm:col-span-2 cursor-pointer">
            <input type="checkbox" className="size-4" {...form.register('active')} />
            Unidade ativa
          </label>
          {saveError && <p className="text-sm text-destructive sm:col-span-2">{saveError}</p>}
          <div className="flex flex-col-reverse gap-2 sm:col-span-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => setEditing(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={updateMutation.isPending}>
              {updateMutation.isPending ? 'Salvando...' : 'Salvar alterações'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Readings & Consumption History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Gauge className="size-5 text-primary" aria-hidden="true" />
            Histórico de Leituras e Consumo
          </CardTitle>
          <CardDescription>
            Leituras em m³ com fotos auditáveis do hidrômetro quando anexadas.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {data.readings.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma leitura registrada ainda.</p>
          ) : (
            data.readings.map((reading) => {
              const photos = data.attachmentsByReadingId.get(reading.id) ?? [];
              const barWidth = Math.max(
                4,
                Math.round((reading.consumption_liters / maxConsumption) * 100),
              );

              return (
                <div
                  key={reading.id}
                  className="rounded-lg border border-border bg-muted/20 p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/periodos/${reading.period_id}`}
                        className="font-semibold text-primary hover:underline"
                      >
                        {formatPeriodLabel(reading.period_id)}
                      </Link>
                      {reading.is_initial_reading && (
                        <Badge variant="outline">Leitura inicial</Badge>
                      )}
                      {reading.meter_replaced && (
                        <Badge variant="secondary">Troca de hidrômetro</Badge>
                      )}
                      {reading.lower_than_previous_confirmed && (
                        <Badge variant="warning">Leitura menor confirmada</Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold">
                        {formatM3(reading.consumption_liters)}
                      </span>
                      {photos.map((photo, idx) => (
                        <Button
                          key={photo.id}
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setPreviewAttachment(photo)}
                        >
                          <Camera className="size-3.5" />
                          {photos.length > 1 ? `Foto ${idx + 1}` : 'Foto'}
                        </Button>
                      ))}
                    </div>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${reading.consumption_liters === 0 ? 0 : barWidth}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span>Anterior: {formatM3(reading.previous_reading_liters)}</span>
                    <span>Atual: {formatM3(reading.current_reading_liters)}</span>
                    {reading.notes && <span className="italic">{reading.notes}</span>}
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Individual Ledger Statement */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Receipt className="size-5 text-primary" aria-hidden="true" />
            Extrato Financeiro Individual
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {visibleLedgerEntries.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum lançamento financeiro registrado.</p>
          ) : (
            visibleLedgerEntries.map((entry) => {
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
              const remaining = calculateRemainingCents(entry.amount_cents, entry.paid_cents);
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
                  : computedStatus === 'paid'
                    ? 'border-l-4 border-l-emerald-500 bg-emerald-50/25 dark:bg-emerald-950/15'
                    : computedStatus === 'overdue'
                      ? 'border-l-4 border-l-red-500 bg-red-50/25 dark:bg-red-950/15'
                      : 'border-l-4 border-l-orange-500 bg-orange-50/30 dark:bg-orange-950/15';

              return (
                <div
                  key={entry.id}
                  className={`space-y-2 rounded-lg border border-border p-3.5 ${cardAccentClass}`}
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-foreground">
                          {formatPeriodLabel(entry.period_id)}
                        </span>
                        {isExtra ? (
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
                        ) : (
                          <Badge variant="outline">{getLedgerEntryTypeLabel(entry.type)}</Badge>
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
                        Vencimento: {formatDatePtBr(entry.due_date)}
                        {entry.reason ? ` · ${entry.reason}` : ''}
                      </p>
                    </div>

                    <div className="text-left sm:text-right">
                      <p className="text-sm font-bold tabular-nums">
                        {formatCurrencyBrl(entry.amount_cents)}
                      </p>
                      {remaining > 0 && entry.paid_cents > 0 && (
                        <p className="text-xs tabular-nums text-amber-600 dark:text-amber-400">
                          Saldo: {formatCurrencyBrl(remaining)}
                        </p>
                      )}
                    </div>
                  </div>

                  {entryReversals.map((rev) => (
                    <p
                      key={rev.id}
                      className="rounded-md bg-muted/40 px-2.5 py-1.5 text-xs text-amber-700 dark:text-amber-300"
                    >
                      Estornado em {formatDatePtBr(rev.created_at.slice(0, 10))}
                      {rev.reason ? ` · Motivo: ${rev.reason}` : ''}
                    </p>
                  ))}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <AttachmentLightbox
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />
    </div>
  );
}
