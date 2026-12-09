import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ScrollText, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { fetchAuditLogs } from './auditService';

function formatTimestampPtBr(iso: string): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

export function AuditPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () => fetchAuditLogs(200),
  });

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = data ?? [];
    if (term.length === 0) return list;
    return list.filter(
      (log) =>
        log.summary.toLowerCase().includes(term) ||
        log.action.toLowerCase().includes(term) ||
        log.actor_name.toLowerCase().includes(term) ||
        log.target_id.toLowerCase().includes(term),
    );
  }, [data, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Trilha de Auditoria</h1>
          <p className="text-sm text-muted-foreground">
            Registro imutável (<em>append-only</em>) de fechamentos, destravamentos, pagamentos,
            estornos e alterações de acesso.
          </p>
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar por ação, ator ou resumo..."
            className="pl-9"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error instanceof Error ? error.message : 'Erro ao carregar logs.'}</span>
        </div>
      )}

      {isLoading ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Carregando trilha de auditoria...
          </CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground">
            <ScrollText className="size-8 opacity-40" />
            <p>Nenhum evento de auditoria registrado ainda.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((log) => (
            <Card key={log.id}>
              <CardContent className="space-y-1.5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{log.action}</Badge>
                    <span className="text-xs font-medium text-muted-foreground">
                      {log.target_table} • {log.target_id}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {formatTimestampPtBr(log.created_at)}
                  </span>
                </div>

                <p className="text-sm font-medium text-foreground">{log.summary}</p>
                <p className="text-xs text-muted-foreground">Por: {log.actor_name}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
