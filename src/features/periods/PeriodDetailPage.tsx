import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Calculator,
  Gauge,
  Lock,
  LockOpen,
  Receipt,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AttachmentLightbox } from '@/components/shared/AttachmentLightbox';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatDatePtBr } from '@/domain';
import { CostsTab } from '@/features/costs/CostsTab';
import { ReadingsTab } from '@/features/readings/ReadingsTab';
import type { AttachmentRecord } from '@/services/attachments';
import { ApportionmentTab } from './ApportionmentTab';
import { fetchPeriodDetail } from './periodsService';

type PeriodTab = 'costs' | 'readings' | 'apportionment';

export function PeriodDetailPage() {
  const { periodId } = useParams<{ periodId: string }>();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<PeriodTab>('readings');
  const [previewAttachment, setPreviewAttachment] = useState<AttachmentRecord | null>(null);

  const handleTabChange = (nextTab: PeriodTab) => {
    setActiveTab(nextTab);
    if (periodId) {
      void queryClient.invalidateQueries({ queryKey: ['period-detail', periodId] });
    }
  };

  const { data, isLoading, error } = useQuery({
    queryKey: ['period-detail', periodId],
    queryFn: () => fetchPeriodDetail(periodId!),
    enabled: Boolean(periodId),
  });

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          Carregando período...
        </CardContent>
      </Card>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Button asChild variant="outline" size="sm">
          <Link to="/periodos">
            <ArrowLeft className="size-4" />
            Voltar para Períodos
          </Link>
        </Button>
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error instanceof Error ? error.message : 'Período não encontrado.'}</span>
        </div>
      </div>
    );
  }

  const { period } = data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="icon" aria-label="Voltar para períodos">
            <Link to="/periodos">
              <ArrowLeft className="size-4" />
            </Link>
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{period.label}</h1>
              {period.accounting_locked ? (
                <Badge variant="secondary">
                  <Lock className="mr-1 size-3" />
                  Totalmente fechado
                </Badge>
              ) : period.readings_locked ? (
                <Badge variant="warning">
                  <Lock className="mr-1 size-3" />
                  Leituras fechadas
                </Badge>
              ) : (
                <Badge variant="success">
                  <LockOpen className="mr-1 size-3" />
                  Aberto
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Vencimento: {formatDatePtBr(period.due_date)}
              {period.notes ? ` • ${period.notes}` : ''}
            </p>
          </div>
        </div>
      </div>

      {/* 3 Tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-border bg-card p-1">
        <button
          type="button"
          onClick={() => handleTabChange('costs')}
          className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors sm:flex-row sm:gap-1.5 sm:text-sm cursor-pointer ${
            activeTab === 'costs'
              ? 'bg-primary text-primary-foreground shadow-xs'
              : 'text-muted-foreground hover:bg-muted'
          }`}
        >
          <Receipt className="size-4 shrink-0" />
          <span className="truncate">Custos ({data.costs.length})</span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('readings')}
          className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors sm:flex-row sm:gap-1.5 sm:text-sm cursor-pointer ${
            activeTab === 'readings'
              ? 'bg-primary text-primary-foreground shadow-xs'
              : 'text-muted-foreground hover:bg-muted'
          }`}
        >
          <Gauge className="size-4 shrink-0" />
          <span className="truncate">Leituras ({data.readings.length})</span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('apportionment')}
          className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors sm:flex-row sm:gap-1.5 sm:text-sm cursor-pointer ${
            activeTab === 'apportionment'
              ? 'bg-primary text-primary-foreground shadow-xs'
              : 'text-muted-foreground hover:bg-muted'
          }`}
        >
          <Calculator className="size-4 shrink-0" />
          <span className="truncate">Rateio</span>
        </button>
      </div>

      {activeTab === 'costs' && (
        <CostsTab
          period={period}
          costs={data.costs}
          attachmentsByCostId={data.costAttachmentsById}
          onPreviewAttachment={setPreviewAttachment}
        />
      )}

      {activeTab === 'readings' && (
        <ReadingsTab
          period={period}
          members={data.members}
          readings={data.readings}
          previousReadingByMember={data.previousReadingByMember}
          historicalConsumptionsByMember={data.historicalConsumptionsByMember}
          attachmentsByReadingId={data.readingAttachmentsById}
          onPreviewAttachment={setPreviewAttachment}
        />
      )}

      {activeTab === 'apportionment' && (
        <ApportionmentTab
          period={period}
          members={data.members}
          costs={data.costs}
          readings={data.readings}
        />
      )}

      <AttachmentLightbox
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />
    </div>
  );
}
