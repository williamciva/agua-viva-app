import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Building2,
  ChevronRight,
  Home,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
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
  formatM3,
  formatPeriodLabel,
  getMemberTypeLabel,
} from '@/domain';
import { useAuth } from '@/features/auth/auth-context';
import { createMember, fetchMembersWithSummary } from './membersService';

type TypeFilter = 'all' | 'residential' | 'community';

const memberSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do sócio ou unidade.'),
  type: z.enum(['residential', 'community']),
  phone: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

type MemberFormValues = z.infer<typeof memberSchema>;

export function MembersPage() {
  const queryClient = useQueryClient();
  const { isAdmin } = useAuth();

  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [search, setSearch] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['members-summary'],
    queryFn: fetchMembersWithSummary,
  });

  const form = useForm<MemberFormValues>({
    resolver: zodResolver(memberSchema),
    defaultValues: { name: '', type: 'residential', phone: '', notes: '' },
  });

  const createMutation = useMutation({
    mutationFn: (values: MemberFormValues) =>
      createMember({
        name: values.name,
        type: values.type,
        phone: values.phone ?? null,
        active: true,
        notes: values.notes ?? null,
      }),
    onSuccess: () => {
      setFormError(null);
      setShowCreateForm(false);
      form.reset();
      void queryClient.invalidateQueries({ queryKey: ['members-summary'] });
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Erro ao cadastrar sócio.');
    },
  });

  const filtered = useMemo(() => {
    const list = data ?? [];
    const term = search.trim().toLowerCase();
    return list.filter(({ member }) => {
      if (typeFilter !== 'all' && member.type !== typeFilter) {
        return false;
      }
      if (term.length > 0 && !member.name.toLowerCase().includes(term)) {
        return false;
      }
      return true;
    });
  }, [data, typeFilter, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Sócios e Unidades</h1>
          <p className="text-sm text-muted-foreground">
            Unidades consumidoras, último consumo registrado e pendências em aberto.
          </p>
        </div>

        {isAdmin && (
          <Button type="button" onClick={() => setShowCreateForm((v) => !v)}>
            {showCreateForm ? <X className="size-4" /> : <Plus className="size-4" />}
            {showCreateForm ? 'Fechar formulário' : 'Novo sócio'}
          </Button>
        )}
      </div>

      {isAdmin && showCreateForm && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle>Cadastrar novo sócio</CardTitle>
            <CardDescription>
              Cada unidade possui um hidrômetro próprio. No primeiro mês, marque como leitura
              inicial para não cobrar consumo retroativo.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={form.handleSubmit((v) => createMutation.mutate(v))}
              className="grid grid-cols-1 gap-4 sm:grid-cols-2"
              noValidate
            >
              <div className="space-y-1.5">
                <Label htmlFor="member-name" required>
                  Nome da unidade / sócio
                </Label>
                <Input
                  id="member-name"
                  required
                  placeholder="Ex.: Maria Silva"
                  {...form.register('name')}
                />
                {form.formState.errors.name && (
                  <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="member-type" required>
                  Tipo de unidade
                </Label>
                <Select
                  value={form.watch('type')}
                  onValueChange={(value) =>
                    form.setValue('type', value as 'residential' | 'community', {
                      shouldValidate: true,
                    })
                  }
                >
                  <SelectTrigger id="member-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="residential">Residencial</SelectItem>
                    <SelectItem value="community">Comunitária / Pública</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="member-phone">WhatsApp (opcional)</Label>
                <Input
                  id="member-phone"
                  type="tel"
                  inputMode="tel"
                  placeholder="(55) 99999-9999"
                  {...form.register('phone')}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="member-notes">Observações (opcional)</Label>
                <Input id="member-notes" placeholder="Referência do hidrômetro" {...form.register('notes')} />
              </div>

              {formError && (
                <p className="text-sm text-destructive sm:col-span-2">{formError}</p>
              )}

              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCreateForm(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Salvando...' : 'Salvar sócio'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={typeFilter === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTypeFilter('all')}
          >
            Todos ({data?.length ?? 0})
          </Button>
          <Button
            type="button"
            variant={typeFilter === 'residential' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTypeFilter('residential')}
          >
            Residenciais
          </Button>
          <Button
            type="button"
            variant={typeFilter === 'community' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTypeFilter('community')}
          >
            Comunitárias
          </Button>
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
            placeholder="Buscar sócio..."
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
          <span>{error instanceof Error ? error.message : 'Erro ao carregar sócios.'}</span>
        </div>
      )}

      {isLoading ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Carregando sócios...
          </CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Nenhum sócio encontrado.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((item) => {
            const { member } = item;
            return (
              <Link key={member.id} to={`/socios/${member.id}`} className="block">
                <Card className="transition-colors hover:border-primary/50">
                  <CardContent className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {member.type === 'community' ? (
                          <Building2 className="size-4 shrink-0 text-primary" aria-hidden="true" />
                        ) : (
                          <Home className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        )}
                        <p className="truncate font-semibold text-foreground">{member.name}</p>
                        <Badge variant="outline">{getMemberTypeLabel(member.type)}</Badge>
                        {!member.active && <Badge variant="warning">Inativo</Badge>}
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span>
                          Último consumo:{' '}
                          <strong className="text-foreground">
                            {item.lastConsumptionLiters !== null
                              ? formatM3(item.lastConsumptionLiters)
                              : '—'}
                          </strong>
                          {item.lastPeriodId ? ` (${formatPeriodLabel(item.lastPeriodId)})` : ''}
                        </span>
                        <span>
                          Em aberto:{' '}
                          <strong
                            className={
                              item.openBalanceCents > 0 ? 'text-amber-700' : 'text-emerald-700'
                            }
                          >
                            {formatCurrencyBrl(item.openBalanceCents)}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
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
