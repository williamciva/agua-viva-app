import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Lock,
  Save,
  Settings,
} from 'lucide-react';
import { useEffect, useState } from 'react';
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
import { useAuth } from '@/features/auth/auth-context';
import { downloadCsvFile } from '@/lib/download';
import {
  buildPeriodLedgerCsv,
  buildPeriodReadingsCsv,
  fetchSettingsAndPeriods,
  updateAppSettings,
} from './settingsService';

export function SettingsPage() {
  const queryClient = useQueryClient();
  const { isSuperAdmin, profile } = useAuth();

  const { data, isLoading, error } = useQuery({
    queryKey: ['app-settings-page'],
    queryFn: fetchSettingsAndPeriods,
  });

  const [associationName, setAssociationName] = useState('Água Viva Campo Novo');
  const [defaultDueDays, setDefaultDueDays] = useState('35');
  const [pixKey, setPixKey] = useState('');
  const [pixReceiverName, setPixReceiverName] = useState('');
  const [exportPeriodId, setExportPeriodId] = useState('');

  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (data?.settings) {
      setAssociationName(data.settings.association_name);
      setDefaultDueDays(String(data.settings.default_due_days));
      setPixKey(data.settings.pix_key ?? '');
      setPixReceiverName(data.settings.pix_receiver_name ?? '');
    }
    if (data?.periods && data.periods.length > 0 && exportPeriodId === '') {
      setExportPeriodId(data.periods[0]!.id);
    }
  }, [data, exportPeriodId]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!profile) throw new Error('Perfil não carregado.');
      const parsedDays = Number.parseInt(defaultDueDays, 10);
      if (!Number.isSafeInteger(parsedDays) || parsedDays <= 0) {
        throw new Error('Prazo de vencimento deve ser um número inteiro positivo.');
      }
      if (associationName.trim().length < 2) {
        throw new Error('Informe o nome da associação.');
      }
      return updateAppSettings({
        associationName,
        defaultDueDays: parsedDays,
        pixKey: pixKey || null,
        pixReceiverName: pixReceiverName || null,
        updatedBy: profile.id,
      });
    },
    onSuccess: () => {
      setActionError(null);
      setSaveMessage('Configurações salvas com sucesso.');
      setTimeout(() => setSaveMessage(null), 3000);
      void queryClient.invalidateQueries({ queryKey: ['app-settings-page'] });
      void queryClient.invalidateQueries({ queryKey: ['ledger-workspace'] });
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Erro ao salvar configurações.');
    },
  });

  const handleExport = async (kind: 'ledger' | 'readings') => {
    if (!exportPeriodId) return;
    setExporting(true);
    setActionError(null);
    try {
      if (kind === 'ledger') {
        const csv = await buildPeriodLedgerCsv(exportPeriodId);
        downloadCsvFile(`contabilidade-${exportPeriodId}.csv`, csv);
      } else {
        const csv = await buildPeriodReadingsCsv(exportPeriodId);
        downloadCsvFile(`leituras-rateio-${exportPeriodId}.csv`, csv);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao exportar CSV.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Configurações</h1>
          <p className="text-sm text-muted-foreground">
            Dados da associação, chave PIX para cobranças WhatsApp, vencimento padrão e exportação
            CSV.
          </p>
        </div>
        <Badge variant={isSuperAdmin ? 'default' : 'secondary'}>
          {isSuperAdmin ? 'Edição habilitada (Super Admin)' : 'Somente leitura (Admin)'}
        </Badge>
      </div>

      {(error || actionError) && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{actionError ?? (error instanceof Error ? error.message : 'Erro ao carregar.')}</span>
        </div>
      )}

      {saveMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800"
        >
          <CheckCircle2 className="size-4 shrink-0" />
          <span>{saveMessage}</span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Settings className="size-4 text-primary" />
            Parâmetros Globais
          </CardTitle>
          <CardDescription>
            {isSuperAdmin
              ? 'Alterações impactam novos períodos e as mensagens de cobrança via WhatsApp.'
              : 'Por governança, apenas Super Admin pode editar chave PIX e prazo padrão de vencimento.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando configurações...</p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveMutation.mutate();
              }}
              className="grid grid-cols-1 gap-4 sm:grid-cols-2"
            >
              <div className="space-y-1.5">
                <Label htmlFor="assoc-name" required>
                  Nome da associação
                </Label>
                <Input
                  id="assoc-name"
                  required
                  value={associationName}
                  disabled={!isSuperAdmin}
                  onChange={(e) => setAssociationName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="due-days" required>
                  Prazo padrão de vencimento (dias)
                </Label>
                <Input
                  id="due-days"
                  type="number"
                  min={1}
                  required
                  inputMode="numeric"
                  value={defaultDueDays}
                  disabled={!isSuperAdmin}
                  onChange={(e) => setDefaultDueDays(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pix-key">Chave PIX (para cobranças WhatsApp)</Label>
                <Input
                  id="pix-key"
                  value={pixKey}
                  disabled={!isSuperAdmin}
                  onChange={(e) => setPixKey(e.target.value)}
                  placeholder="CNPJ, e-mail, telefone ou chave aleatória"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pix-receiver">Nome do recebedor PIX</Label>
                <Input
                  id="pix-receiver"
                  value={pixReceiverName}
                  disabled={!isSuperAdmin}
                  onChange={(e) => setPixReceiverName(e.target.value)}
                  placeholder="Ex.: Associação Água Viva Campo Novo"
                />
              </div>

              <div className="flex items-center justify-between gap-2 sm:col-span-2">
                {!isSuperAdmin ? (
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Lock className="size-3.5" />
                    Edição bloqueada no banco (RLS) para contas Admin comuns.
                  </p>
                ) : (
                  <span />
                )}

                {isSuperAdmin && (
                  <Button type="submit" disabled={saveMutation.isPending}>
                    <Save className="size-4" />
                    {saveMutation.isPending ? 'Salvando...' : 'Salvar configurações'}
                  </Button>
                )}
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {/* CSV Export Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Download className="size-4 text-primary" />
            Exportação CSV (Excel / LibreOffice PT-BR)
          </CardTitle>
          <CardDescription>
            Arquivos gerados com separador ponto e vírgula (<code>;</code>), UTF-8 BOM e valores em
            pt-BR.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="max-w-xs space-y-1.5">
            <Label htmlFor="csv-period">Período</Label>
            <Select value={exportPeriodId} onValueChange={setExportPeriodId}>
              <SelectTrigger id="csv-period">
                <SelectValue placeholder="Selecione o período" />
              </SelectTrigger>
              <SelectContent>
                {(data?.periods ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              disabled={!exportPeriodId || exporting}
              onClick={() => void handleExport('ledger')}
            >
              <Download className="size-4" />
              Exportar Contabilidade (.csv)
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!exportPeriodId || exporting}
              onClick={() => void handleExport('readings')}
            >
              <Download className="size-4" />
              Exportar Leituras &amp; Rateio (.csv)
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
