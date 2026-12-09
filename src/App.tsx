import { CheckCircle2, Cloud, Droplets, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  calculateApportionment,
  formatCurrencyBrl,
  formatM3,
  formatRatePerM3,
} from '@/domain';
import { isSupabaseConfigured } from '@/services/supabase';

const SAMPLE_PREVIEW = calculateApportionment(22336, [
  { memberId: 'colegio', consumptionLiters: 25000 },
  { memberId: 'salao', consumptionLiters: 18000 },
  { memberId: 'residencias', consumptionLiters: 80000 },
]);

export function App() {
  const supabaseReady = isSupabaseConfigured();

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
              <Droplets className="size-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight sm:text-lg">
                Água Viva Campo Novo
              </h1>
              <p className="text-xs text-muted-foreground sm:text-sm">
                Gestão comunitária de consumo, rateio e contabilidade
              </p>
            </div>
          </div>

          <Badge variant={supabaseReady ? 'success' : 'warning'}>
            {supabaseReady ? 'Supabase conectado' : 'Configuração pendente'}
          </Badge>
        </div>
      </header>

      <main className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-6 sm:px-6">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Fase 1 — Fundação &amp; Motor de Domínio</CardTitle>
              <Badge variant="secondary">PWA Mobile-First</Badge>
            </div>
            <CardDescription>
              Base React 19 + TypeScript strict + Tailwind CSS + Supabase Free Tier (modo online)
              com motor de cálculo puro em centavos e litros inteiros.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />
                <span>Custo de referência</span>
              </div>
              <p className="mt-1 text-lg font-semibold">
                {formatCurrencyBrl(SAMPLE_PREVIEW.totalCostCents)}
              </p>
            </div>

            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Droplets className="size-4 text-primary" aria-hidden="true" />
                <span>Consumo simulado</span>
              </div>
              <p className="mt-1 text-lg font-semibold">
                {formatM3(SAMPLE_PREVIEW.totalConsumptionLiters)}
              </p>
            </div>

            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
                <span>Tarifa exata</span>
              </div>
              <p className="mt-1 text-lg font-semibold">
                {formatRatePerM3(SAMPLE_PREVIEW.rate.ratePerM3Reais)}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Cloud className="size-5 text-primary" aria-hidden="true" />
              <CardTitle>Conexão Supabase Free Tier</CardTitle>
            </div>
            <CardDescription>
              {supabaseReady
                ? 'Variáveis públicas configuradas em modo online. Pronto para as migrações SQL, RLS e autenticação da Fase 2.'
                : 'Copie `.env.example` para `.env.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` para iniciar a Fase 2.'}
            </CardDescription>
          </CardHeader>
        </Card>
      </main>
    </div>
  );
}
