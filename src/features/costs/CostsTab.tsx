import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Lock, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { AttachmentUploader } from '@/components/shared/AttachmentUploader';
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
  formatCurrencyBrl,
  getCostCategoryLabel,
  parseReaisInputToCents,
} from '@/domain';
import { useAuth } from '@/features/auth/auth-context';
import {
  createCost,
  deleteCost,
  type CostRow,
  type PeriodRow,
} from '@/features/periods/periodsService';
import type { AttachmentRecord } from '@/services/attachments';
import type { CostCategory } from '@/services/supabase';

interface CostsTabProps {
  readonly period: PeriodRow;
  readonly costs: readonly CostRow[];
  readonly attachmentsByCostId: ReadonlyMap<string, readonly AttachmentRecord[]>;
  readonly onPreviewAttachment: (att: AttachmentRecord) => void;
}

const MAX_ATTACHMENTS_PER_COST = 5;

export function CostsTab({
  period,
  costs,
  attachmentsByCostId,
  onPreviewAttachment,
}: CostsTabProps) {
  const queryClient = useQueryClient();
  const { isAdmin, profile } = useAuth();

  const [showAddDialog, setShowAddDialog] = useState(false);
  const [category, setCategory] = useState<CostCategory>('electricity');
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const canEdit = isAdmin && !period.readings_locked;
  const totalCostCents = costs.reduce((acc, c) => acc + c.amount_cents, 0);

  const invalidatePeriod = () => {
    void queryClient.invalidateQueries({ queryKey: ['period-detail', period.id] });
    void queryClient.invalidateQueries({ queryKey: ['periods-list'] });
  };

  const addMutation = useMutation({
    mutationFn: async () => {
      const amountCents = parseReaisInputToCents(amountInput);
      if (amountCents === null || amountCents <= 0) {
        throw new Error('Informe um valor válido maior que R$ 0,00.');
      }
      if (description.trim().length < 2) {
        throw new Error('Informe uma descrição para a despesa.');
      }
      if (!profile) {
        throw new Error('Perfil não carregado.');
      }
      return createCost({
        periodId: period.id,
        category,
        description,
        amountCents,
        createdBy: profile.id,
      });
    },
    onSuccess: () => {
      setFormError(null);
      setDescription('');
      setAmountInput('');
      setShowAddDialog(false);
      invalidatePeriod();
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Erro ao adicionar custo.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteCost,
    onSuccess: () => {
      setFormError(null);
      invalidatePeriod();
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Erro ao remover custo.');
    },
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Total de Custos</CardTitle>
              <CardDescription>Despesas rateadas neste período.</CardDescription>
            </div>
            <div className="flex items-center gap-3">
              <p className="text-2xl font-semibold tabular-nums text-primary">
                {formatCurrencyBrl(totalCostCents)}
              </p>
              {canEdit && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setFormError(null);
                    setShowAddDialog(true);
                  }}
                >
                  <Plus className="size-4" />
                  Adicionar
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
      </Card>

      {period.readings_locked && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <Lock className="size-4 shrink-0" />
          <span>Leituras fechadas: custos e anexos estão travados contra edição.</span>
        </div>
      )}

      <Dialog
        open={canEdit && showAddDialog}
        onClose={() => setShowAddDialog(false)}
        title="Adicionar despesa"
        description={`Lançar custo em ${period.label}.`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addMutation.mutate();
          }}
          className="grid grid-cols-1 gap-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="cost-category" required>
              Categoria
            </Label>
            <Select
              value={category}
              onValueChange={(value) => setCategory(value as CostCategory)}
            >
              <SelectTrigger id="cost-category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="electricity">Eletricidade</SelectItem>
                <SelectItem value="maintenance">Manutenção</SelectItem>
                <SelectItem value="operational">Operacional</SelectItem>
                <SelectItem value="other">Outros</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cost-desc" required>
              Descrição
            </Label>
            <Input
              id="cost-desc"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: Conta de energia elétrica"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cost-amount" required>
              Valor (R$)
            </Label>
            <Input
              id="cost-amount"
              type="text"
              inputMode="decimal"
              required
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="223,36"
            />
          </div>

          {formError && (
            <div className="flex items-center gap-1.5 text-xs text-destructive">
              <AlertCircle className="size-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => setShowAddDialog(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={addMutation.isPending}>
              <Plus className="size-4" />
              {addMutation.isPending ? 'Salvando...' : 'Adicionar custo'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Costs list */}
      {costs.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            Nenhuma despesa lançada neste período.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {costs.map((cost) => {
            const costAttachments = attachmentsByCostId.get(cost.id) ?? [];
            return (
              <Card key={cost.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">{getCostCategoryLabel(cost.category)}</Badge>
                        <p className="font-semibold text-foreground">{cost.description}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <p className="text-base font-bold">{formatCurrencyBrl(cost.amount_cents)}</p>
                      {canEdit && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Excluir despesa"
                          disabled={deleteMutation.isPending}
                          onClick={() => deleteMutation.mutate(cost.id)}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </div>

                  {profile && (canEdit || costAttachments.length > 0) && (
                    <AttachmentUploader
                      periodId={period.id}
                      entityType="cost"
                      entityId={cost.id}
                      role="cost_receipt"
                      uploadedBy={profile.id}
                      attachments={costAttachments}
                      maxFiles={MAX_ATTACHMENTS_PER_COST}
                      canEdit={canEdit}
                      buttonLabel="Anexar nota/PDF"
                      onUploaded={invalidatePeriod}
                      onDeleted={invalidatePeriod}
                      onPreview={onPreviewAttachment}
                    />
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
