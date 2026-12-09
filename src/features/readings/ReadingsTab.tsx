import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  Lock,
  Save,
  Search,
  Wrench,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { AttachmentUploader } from '@/components/shared/AttachmentUploader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
  buildReadingId,
  calculateReadingConsumption,
  detectAtypicalConsumption,
  formatM3,
  parseM3InputToLiters,
} from '@/domain';
import { useAuth } from '@/features/auth/auth-context';
import {
  saveReading,
  type MemberRow,
  type PeriodRow,
  type ReadingRow,
} from '@/features/periods/periodsService';
import type { AttachmentRecord } from '@/services/attachments';

interface ReadingsTabProps {
  readonly period: PeriodRow;
  readonly members: readonly MemberRow[];
  readonly readings: readonly ReadingRow[];
  readonly previousReadingByMember: ReadonlyMap<string, number>;
  readonly historicalConsumptionsByMember: ReadonlyMap<string, readonly number[]>;
  readonly attachmentsByReadingId: ReadonlyMap<string, readonly AttachmentRecord[]>;
  readonly onPreviewAttachment: (att: AttachmentRecord) => void;
}

interface ReadingCardProps {
  readonly period: PeriodRow;
  readonly member: MemberRow;
  readonly existingReading: ReadingRow | undefined;
  readonly defaultPreviousLiters: number;
  readonly historicalConsumptions: readonly number[];
  readonly attachments: readonly AttachmentRecord[];
  readonly canEdit: boolean;
  readonly currentUserId: string | null;
  readonly onSaved: () => void;
  readonly onPreviewAttachment: (att: AttachmentRecord) => void;
}

function formatLitersForInput(liters: number | null | undefined): string {
  if (liters === null || liters === undefined) {
    return '';
  }
  return (liters / 1000).toFixed(3).replace('.', ',');
}

function ReadingMemberCard({
  period,
  member,
  existingReading,
  defaultPreviousLiters,
  historicalConsumptions,
  attachments,
  canEdit,
  currentUserId,
  onSaved,
  onPreviewAttachment,
}: ReadingCardProps) {
  const prevLiters = existingReading?.previous_reading_liters ?? defaultPreviousLiters;

  const [currentInput, setCurrentInput] = useState<string>(
    existingReading ? formatLitersForInput(existingReading.current_reading_liters) : '',
  );
  const [isInitial, setIsInitial] = useState<boolean>(
    existingReading?.is_initial_reading ?? period.kind === 'baseline',
  );
  const [meterReplaced, setMeterReplaced] = useState<boolean>(
    existingReading?.meter_replaced ?? false,
  );
  const [prevFinalInput, setPrevFinalInput] = useState<string>(
    formatLitersForInput(existingReading?.previous_meter_final_liters),
  );
  const [newInitInput, setNewInitInput] = useState<string>(
    existingReading?.new_meter_initial_liters !== null &&
      existingReading?.new_meter_initial_liters !== undefined
      ? formatLitersForInput(existingReading.new_meter_initial_liters)
      : '0,000',
  );
  const [notes, setNotes] = useState<string>(existingReading?.notes ?? '');
  const [lowerConfirmed, setLowerConfirmed] = useState<boolean>(
    existingReading?.lower_than_previous_confirmed ?? false,
  );
  const [showLowerWarning, setShowLowerWarning] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState<boolean>(false);

  const parsedCurrentLiters = parseM3InputToLiters(currentInput);
  const parsedPrevFinalLiters = parseM3InputToLiters(prevFinalInput);
  const parsedNewInitLiters = parseM3InputToLiters(newInitInput);

  const liveCalculation = useMemo(() => {
    if (parsedCurrentLiters === null) {
      return null;
    }
    if (meterReplaced) {
      if (parsedPrevFinalLiters === null || parsedNewInitLiters === null) {
        return null;
      }
      return calculateReadingConsumption({
        previousReadingLiters: prevLiters,
        currentReadingLiters: parsedCurrentLiters,
        isInitialReading: isInitial,
        meterReplaced: true,
        previousMeterFinalLiters: parsedPrevFinalLiters,
        newMeterInitialLiters: parsedNewInitLiters,
      });
    }
    return calculateReadingConsumption({
      previousReadingLiters: prevLiters,
      currentReadingLiters: parsedCurrentLiters,
      isInitialReading: isInitial,
      meterReplaced: false,
      lowerThanPreviousConfirmed: lowerConfirmed,
    });
  }, [
    parsedCurrentLiters,
    parsedPrevFinalLiters,
    parsedNewInitLiters,
    prevLiters,
    isInitial,
    meterReplaced,
    lowerConfirmed,
  ]);

  const atypicalCheck = useMemo(() => {
    if (liveCalculation === null || isInitial || period.kind === 'baseline') {
      return null;
    }
    return detectAtypicalConsumption(liveCalculation.consumptionLiters, historicalConsumptions);
  }, [liveCalculation, isInitial, period.kind, historicalConsumptions]);

  const readingId = buildReadingId(period.id, member.id);

  const mutation = useMutation({
    mutationFn: async (overrideLowerConfirmed: boolean) => {
      if (currentUserId === null) {
        throw new Error('Usuário não autenticado.');
      }
      if (parsedCurrentLiters === null) {
        throw new Error('Informe a leitura atual em m³.');
      }
      if (meterReplaced && (parsedPrevFinalLiters === null || parsedNewInitLiters === null)) {
        throw new Error(
          'Na troca de hidrômetro, informe a leitura final do antigo e a inicial do novo.',
        );
      }

      const calc = calculateReadingConsumption({
        previousReadingLiters: prevLiters,
        currentReadingLiters: parsedCurrentLiters,
        isInitialReading: isInitial,
        meterReplaced,
        previousMeterFinalLiters: meterReplaced ? parsedPrevFinalLiters : null,
        newMeterInitialLiters: meterReplaced ? parsedNewInitLiters : null,
        lowerThanPreviousConfirmed: overrideLowerConfirmed,
      });

      if (calc.requiresConfirmation) {
        setShowLowerWarning(true);
        return null;
      }

      return saveReading({
        periodId: period.id,
        memberId: member.id,
        previousReadingLiters: prevLiters,
        currentReadingLiters: parsedCurrentLiters,
        isInitialReading: isInitial,
        meterReplaced,
        lowerThanPreviousConfirmed: calc.isLowerThanPrevious && overrideLowerConfirmed,
        previousMeterFinalLiters: meterReplaced ? parsedPrevFinalLiters : null,
        newMeterInitialLiters: meterReplaced ? parsedNewInitLiters : null,
        consumptionLiters: calc.consumptionLiters,
        notes,
        updatedBy: currentUserId,
      });
    },
    onSuccess: (saved) => {
      if (saved === null) {
        return;
      }
      setErrorMsg(null);
      setShowLowerWarning(false);
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 2000);
      onSaved();
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar leitura.');
    },
  });

  const currentPhotos = attachments.filter((a) => a.role === 'meter_current');
  const oldMeterPhotos = attachments.filter((a) => a.role === 'meter_old');
  const newMeterPhotos = attachments.filter((a) => a.role === 'meter_new');

  return (
    <Card className={existingReading ? undefined : 'border-dashed'}>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-foreground">{member.name}</p>
              {existingReading ? (
                <Badge variant="success">Lançada</Badge>
              ) : (
                <Badge variant="outline">Pendente</Badge>
              )}
              {existingReading?.lower_than_previous_confirmed && (
                <Badge variant="warning">Leitura menor confirmada</Badge>
              )}
              {existingReading?.meter_replaced && (
                <Badge variant="secondary">Troca de hidrômetro</Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Leitura anterior: <strong>{formatM3(prevLiters)}</strong>
            </p>
          </div>

          <div className="text-right">
            <p className="text-xs text-muted-foreground">Consumo</p>
            <p className="text-base font-bold text-primary">
              {liveCalculation !== null
                ? formatM3(liveCalculation.consumptionLiters)
                : existingReading
                  ? formatM3(existingReading.consumption_liters)
                  : '—'}
            </p>
          </div>
        </div>

        {/* Lower than previous explicit 3-option confirmation */}
        {showLowerWarning && parsedCurrentLiters !== null && (
          <div
            role="alert"
            className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
          >
            <p className="font-semibold">
              A leitura informada ({formatM3(parsedCurrentLiters)}) é menor que a leitura anterior (
              {formatM3(prevLiters)}). O consumo calculado será 0,000 m³. Como deseja prosseguir?
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11"
                onClick={() => setShowLowerWarning(false)}
              >
                1. Corrigir leitura
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="min-h-11"
                onClick={() => {
                  setMeterReplaced(true);
                  setShowLowerWarning(false);
                }}
              >
                <Wrench className="size-3.5" />
                2. Marcar troca de hidrômetro
              </Button>
              <Button
                type="button"
                variant="default"
                size="sm"
                className="min-h-11"
                onClick={() => {
                  setLowerConfirmed(true);
                  mutation.mutate(true);
                }}
              >
                3. Continuar (0,000 m³)
              </Button>
            </div>
          </div>
        )}

        {canEdit ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor={`reading-${member.id}`} required>
                  Leitura atual (m³)
                </Label>
                <Input
                  id={`reading-${member.id}`}
                  type="text"
                  inputMode="decimal"
                  required
                  value={currentInput}
                  onChange={(e) => {
                    setCurrentInput(e.target.value);
                    setLowerConfirmed(false);
                    setShowLowerWarning(false);
                  }}
                  placeholder="Ex.: 123,450"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor={`notes-${member.id}`}>Observação (opcional)</Label>
                <Input
                  id={`notes-${member.id}`}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Anotação de campo..."
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex min-h-9 items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isInitial}
                  onChange={(e) => setIsInitial(e.target.checked)}
                />
                Leitura inicial (novo sócio, consumo 0)
              </label>

              <label className="flex min-h-9 items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={meterReplaced}
                  onChange={(e) => {
                    setMeterReplaced(e.target.checked);
                    setShowLowerWarning(false);
                  }}
                />
                Troca de hidrômetro
              </label>
            </div>

            {meterReplaced && (
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor={`old-final-${member.id}`} required>
                    Leitura final do relógio antigo (m³)
                  </Label>
                  <Input
                    id={`old-final-${member.id}`}
                    type="text"
                    inputMode="decimal"
                    required
                    value={prevFinalInput}
                    onChange={(e) => setPrevFinalInput(e.target.value)}
                    placeholder="Última marcação antes da troca"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`new-init-${member.id}`} required>
                    Leitura inicial do relógio novo (m³)
                  </Label>
                  <Input
                    id={`new-init-${member.id}`}
                    type="text"
                    inputMode="decimal"
                    required
                    value={newInitInput}
                    onChange={(e) => setNewInitInput(e.target.value)}
                    placeholder="0,000"
                  />
                </div>
              </div>
            )}

            {errorMsg && <p className="text-xs text-destructive">{errorMsg}</p>}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap gap-2">
                {currentUserId && !meterReplaced && (
                  <AttachmentUploader
                    periodId={period.id}
                    entityType="reading"
                    entityId={readingId}
                    role="meter_current"
                    uploadedBy={currentUserId}
                    attachments={currentPhotos}
                    maxFiles={1}
                    canEdit={canEdit}
                    buttonLabel="Foto do hidrômetro"
                    onUploaded={onSaved}
                    onDeleted={onSaved}
                    onPreview={onPreviewAttachment}
                  />
                )}
                {currentUserId && meterReplaced && (
                  <>
                    <AttachmentUploader
                      periodId={period.id}
                      entityType="reading"
                      entityId={readingId}
                      role="meter_old"
                      uploadedBy={currentUserId}
                      attachments={oldMeterPhotos}
                      maxFiles={1}
                      canEdit={canEdit}
                      buttonLabel="Foto relógio antigo"
                      onUploaded={onSaved}
                      onDeleted={onSaved}
                      onPreview={onPreviewAttachment}
                    />
                    <AttachmentUploader
                      periodId={period.id}
                      entityType="reading"
                      entityId={readingId}
                      role="meter_new"
                      uploadedBy={currentUserId}
                      attachments={newMeterPhotos}
                      maxFiles={1}
                      canEdit={canEdit}
                      buttonLabel="Foto relógio novo"
                      onUploaded={onSaved}
                      onDeleted={onSaved}
                      onPreview={onPreviewAttachment}
                    />
                  </>
                )}
              </div>

              <Button
                type="button"
                size="sm"
                className="min-h-11"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate(lowerConfirmed)}
              >
                {justSaved ? (
                  <>
                    <Check className="size-4" />
                    Salvo
                  </>
                ) : (
                  <>
                    <Save className="size-4" />
                    {mutation.isPending ? 'Salvando...' : 'Salvar leitura'}
                  </>
                )}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2 text-xs text-muted-foreground">
            <p>
              Leitura atual:{' '}
              <strong className="text-foreground">
                {existingReading ? formatM3(existingReading.current_reading_liters) : '—'}
              </strong>
            </p>
            {existingReading?.notes && <p className="italic">{existingReading.notes}</p>}
            {attachments.length > 0 && currentUserId && (
              <AttachmentUploader
                periodId={period.id}
                entityType="reading"
                entityId={readingId}
                role="meter_current"
                uploadedBy={currentUserId}
                attachments={attachments}
                maxFiles={2}
                canEdit={false}
                onUploaded={onSaved}
                onDeleted={onSaved}
                onPreview={onPreviewAttachment}
              />
            )}
          </div>
        )}

        {/* Non-blocking atypical consumption / possible leak warning */}
        {atypicalCheck?.isAtypical && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-semibold">{atypicalCheck.message}</p>
              <p className="mt-0.5">
                Média dos últimos {atypicalCheck.sampleCount} meses:{' '}
                <strong>{formatM3(Math.round(atypicalCheck.averageLiters ?? 0))}</strong>. Você pode
                corrigir ou salvar normalmente.
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

type ReadingsSortBy =
  | 'name_asc'
  | 'name_desc'
  | 'reading_desc'
  | 'reading_asc'
  | 'consumption_desc'
  | 'consumption_asc'
  | 'pending_first';

export function ReadingsTab({
  period,
  members,
  readings,
  previousReadingByMember,
  historicalConsumptionsByMember,
  attachmentsByReadingId,
  onPreviewAttachment,
}: ReadingsTabProps) {
  const queryClient = useQueryClient();
  const { isAdmin, profile } = useAuth();
  const canEdit = isAdmin && !period.readings_locked;

  const [sortBy, setSortBy] = useState<ReadingsSortBy>('name_asc');
  const [search, setSearch] = useState('');

  const readingsByMemberId = useMemo(() => {
    const map = new Map<string, ReadingRow>();
    for (const r of readings) {
      map.set(r.member_id, r);
    }
    return map;
  }, [readings]);

  const visibleMembers = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered = members.filter((m) => {
      if (!m.active && !readingsByMemberId.has(m.id)) {
        return false;
      }
      if (term.length > 0 && !m.name.toLowerCase().includes(term)) {
        return false;
      }
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      const readA = readingsByMemberId.get(a.id);
      const readB = readingsByMemberId.get(b.id);
      const currA = readA?.current_reading_liters ?? previousReadingByMember.get(a.id) ?? 0;
      const currB = readB?.current_reading_liters ?? previousReadingByMember.get(b.id) ?? 0;
      const consA = readA?.consumption_liters ?? -1;
      const consB = readB?.consumption_liters ?? -1;

      switch (sortBy) {
        case 'name_asc':
          return a.name.localeCompare(b.name, 'pt-BR');
        case 'name_desc':
          return b.name.localeCompare(a.name, 'pt-BR');
        case 'reading_desc':
          return currB - currA || a.name.localeCompare(b.name, 'pt-BR');
        case 'reading_asc':
          return currA - currB || a.name.localeCompare(b.name, 'pt-BR');
        case 'consumption_desc':
          return consB - consA || a.name.localeCompare(b.name, 'pt-BR');
        case 'consumption_asc':
          return consA - consB || a.name.localeCompare(b.name, 'pt-BR');
        case 'pending_first': {
          const pendA = readA ? 1 : 0;
          const pendB = readB ? 1 : 0;
          return pendA - pendB || a.name.localeCompare(b.name, 'pt-BR');
        }
      }
    });
    return sorted;
  }, [members, readingsByMemberId, previousReadingByMember, sortBy, search]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['period-detail', period.id] });
    void queryClient.invalidateQueries({ queryKey: ['periods-list'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard-data'] });
  };

  return (
    <div className="space-y-3">
      {period.readings_locked && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <Lock className="size-4 shrink-0" />
          <span>
            Leituras fechadas: edições e novos anexos de hidrômetros estão bloqueados.
          </span>
        </div>
      )}

      {/* Search & Sort bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar sócio..."
            className="pl-9"
          />
        </div>

        <Select
          value={sortBy}
          onValueChange={(value) => setSortBy(value as ReadingsSortBy)}
        >
          <SelectTrigger aria-label="Ordenar leituras">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="name_asc">Ordenar: Nome (A → Z)</SelectItem>
            <SelectItem value="name_desc">Ordenar: Nome (Z → A)</SelectItem>
            <SelectItem value="reading_desc">Ordenar: Maior leitura (m³)</SelectItem>
            <SelectItem value="reading_asc">Ordenar: Menor leitura (m³)</SelectItem>
            <SelectItem value="consumption_desc">Ordenar: Maior consumo (m³)</SelectItem>
            <SelectItem value="consumption_asc">Ordenar: Menor consumo (m³)</SelectItem>
            <SelectItem value="pending_first">Ordenar: Pendentes primeiro</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {visibleMembers.map((member) => {
        const existingReading = readingsByMemberId.get(member.id);
        const readingId = buildReadingId(period.id, member.id);
        return (
          <ReadingMemberCard
            key={`${period.id}_${member.id}_${existingReading?.updated_at ?? 'new'}`}
            period={period}
            member={member}
            existingReading={existingReading}
            defaultPreviousLiters={previousReadingByMember.get(member.id) ?? 0}
            historicalConsumptions={historicalConsumptionsByMember.get(member.id) ?? []}
            attachments={attachmentsByReadingId.get(readingId) ?? []}
            canEdit={canEdit}
            currentUserId={profile?.id ?? null}
            onSaved={invalidate}
            onPreviewAttachment={onPreviewAttachment}
          />
        );
      })}
    </div>
  );
}
