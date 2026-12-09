import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  Link2,
  Search,
  Shield,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/features/auth/auth-context';
import type { UserRole } from '@/services/supabase';
import {
  fetchUsersDirectory,
  syncProfileMembers,
  updateUserAccess,
  type MemberSummary,
  type UserWithMembers,
} from './usersService';

type StatusFilter = 'all' | 'pending' | 'active';

const ROLE_LABELS: Readonly<Record<UserRole, string>> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  user: 'Usuário',
};

export function UsersPage() {
  const queryClient = useQueryClient();
  const { profile: currentProfile, isSuperAdmin } = useAuth();

  const [filter, setFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [editingLinksUser, setEditingLinksUser] = useState<UserWithMembers | null>(null);
  const [draftMemberIds, setDraftMemberIds] = useState<string[]>([]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['users-directory'],
    queryFn: fetchUsersDirectory,
  });

  const accessMutation = useMutation({
    mutationFn: updateUserAccess,
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['users-directory'] });
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Erro ao atualizar acesso.');
    },
  });

  const linksMutation = useMutation({
    mutationFn: syncProfileMembers,
    onSuccess: () => {
      setActionError(null);
      setEditingLinksUser(null);
      void queryClient.invalidateQueries({ queryKey: ['users-directory'] });
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Erro ao atualizar vínculos.');
    },
  });

  const membersById = useMemo(() => {
    const map = new Map<string, MemberSummary>();
    for (const member of data?.members ?? []) {
      map.set(member.id, member);
    }
    return map;
  }, [data?.members]);

  const filteredUsers = useMemo(() => {
    const list = data?.users ?? [];
    const term = search.trim().toLowerCase();

    return list.filter(({ profile }) => {
      if (filter === 'pending' && profile.active) {
        return false;
      }
      if (filter === 'active' && !profile.active) {
        return false;
      }
      if (term.length > 0) {
        const matchesName = profile.display_name.toLowerCase().includes(term);
        const matchesEmail = profile.email.toLowerCase().includes(term);
        return matchesName || matchesEmail;
      }
      return true;
    });
  }, [data?.users, filter, search]);

  const pendingCount = useMemo(
    () => (data?.users ?? []).filter((u) => !u.profile.active).length,
    [data?.users],
  );

  const canManageTarget = (target: UserWithMembers['profile']): boolean => {
    if (currentProfile === null || target.id === currentProfile.id) {
      return false;
    }
    if (isSuperAdmin) {
      return true;
    }
    return target.role === 'user';
  };

  const openLinksEditor = (entry: UserWithMembers) => {
    setActionError(null);
    setEditingLinksUser(entry);
    setDraftMemberIds([...entry.memberIds]);
  };

  const toggleDraftMember = (memberId: string) => {
    setDraftMemberIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId],
    );
  };

  const handleSaveLinks = () => {
    if (editingLinksUser === null) {
      return;
    }
    linksMutation.mutate({
      profileId: editingLinksUser.profile.id,
      currentMemberIds: editingLinksUser.memberIds,
      nextMemberIds: draftMemberIds,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Gestão de Usuários</h1>
          <p className="text-sm text-muted-foreground">
            {isSuperAdmin
              ? 'Aprove contas, gerencie papéis e vincule unidades consumidoras.'
              : 'Aprove ou desative usuários comuns e vincule unidades consumidoras.'}
          </p>
        </div>
        {pendingCount > 0 && (
          <Badge variant="warning">
            {pendingCount} {pendingCount === 1 ? 'pendente' : 'pendentes'}
          </Badge>
        )}
      </div>

      {/* Filters and Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          <Button
            type="button"
            variant={filter === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('all')}
          >
            Todos ({data?.users.length ?? 0})
          </Button>
          <Button
            type="button"
            variant={filter === 'pending' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('pending')}
          >
            Pendentes / Inativos ({pendingCount})
          </Button>
          <Button
            type="button"
            variant={filter === 'active' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('active')}
          >
            Ativos ({(data?.users.length ?? 0) - pendingCount})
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
            placeholder="Buscar por nome ou e-mail..."
            className="pl-9"
          />
        </div>
      </div>

      {(error || actionError) && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{actionError ?? (error instanceof Error ? error.message : 'Erro ao carregar dados.')}</span>
        </div>
      )}

      {/* Linked Units Editor Panel */}
      {editingLinksUser && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Link2 className="size-4 text-primary" aria-hidden="true" />
              Vincular unidades — {editingLinksUser.profile.display_name}
            </CardTitle>
            <CardDescription>
              Selecione as unidades consumidoras (hidrômetros) que esta conta acompanha no card
              &ldquo;Minhas Unidades&rdquo;.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {(data?.members.length ?? 0) === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhum sócio cadastrado ainda. Os sócios serão importados na Fase 3.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {(data?.members ?? []).map((member) => {
                  const checked = draftMemberIds.includes(member.id);
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => toggleDraftMember(member.id)}
                      className={`flex min-h-11 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors cursor-pointer ${
                        checked
                          ? 'border-primary bg-secondary text-secondary-foreground'
                          : 'border-border bg-card hover:bg-muted/50'
                      }`}
                    >
                      <span className="truncate font-medium">{member.name}</span>
                      {checked && <Check className="size-4 shrink-0 text-primary" />}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingLinksUser(null)}
                disabled={linksMutation.isPending}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={handleSaveLinks}
                disabled={linksMutation.isPending || (data?.members.length ?? 0) === 0}
              >
                {linksMutation.isPending ? 'Salvando...' : 'Salvar vínculos'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Users List */}
      {isLoading ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Carregando usuários...
          </CardContent>
        </Card>
      ) : filteredUsers.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground">
            <Users className="size-8 opacity-40" aria-hidden="true" />
            <p>Nenhum usuário encontrado com os filtros aplicados.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {filteredUsers.map((entry) => {
            const { profile, memberIds } = entry;
            const isSelf = currentProfile?.id === profile.id;
            const editable = canManageTarget(profile);
            const isMutating = accessMutation.isPending;

            return (
              <Card key={profile.id}>
                <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-semibold text-foreground">
                        {profile.display_name}
                      </p>
                      {isSelf && <Badge variant="outline">Você</Badge>}
                      <Badge
                        variant={
                          profile.role === 'super_admin'
                            ? 'default'
                            : profile.role === 'admin'
                              ? 'secondary'
                              : 'outline'
                        }
                      >
                        <Shield className="mr-1 size-3" aria-hidden="true" />
                        {ROLE_LABELS[profile.role]}
                      </Badge>
                      <Badge variant={profile.active ? 'success' : 'warning'}>
                        {profile.active ? 'Ativo' : 'Pendente / Inativo'}
                      </Badge>
                    </div>

                    <p className="truncate text-xs text-muted-foreground">{profile.email}</p>

                    {memberIds.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {memberIds.map((memberId) => (
                          <span
                            key={memberId}
                            className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                          >
                            {membersById.get(memberId)?.name ?? memberId}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    {isSuperAdmin && !isSelf && (
                      <div className="w-full sm:w-40">
                        <Select
                          value={profile.role}
                          disabled={isMutating}
                          onValueChange={(value) => {
                            accessMutation.mutate({
                              profileId: profile.id,
                              active: profile.active,
                              role: value as UserRole,
                            });
                          }}
                        >
                          <SelectTrigger aria-label={`Papel de ${profile.display_name}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="user">Usuário</SelectItem>
                            <SelectItem value="admin">Admin</SelectItem>
                            <SelectItem value="super_admin">Super Admin</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {(isSuperAdmin || profile.role === 'user') && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-11"
                        onClick={() => openLinksEditor(entry)}
                      >
                        <Link2 className="size-4" aria-hidden="true" />
                        Unidades ({memberIds.length})
                      </Button>
                    )}

                    {editable && (
                      <Button
                        type="button"
                        variant={profile.active ? 'outline' : 'default'}
                        size="sm"
                        className="min-h-11"
                        disabled={isMutating}
                        onClick={() =>
                          accessMutation.mutate({
                            profileId: profile.id,
                            active: !profile.active,
                          })
                        }
                      >
                        {profile.active ? (
                          <>
                            <UserX className="size-4" aria-hidden="true" />
                            Desativar
                          </>
                        ) : (
                          <>
                            <UserCheck className="size-4" aria-hidden="true" />
                            Ativar
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
