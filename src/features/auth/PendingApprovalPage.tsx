import { Clock, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useAuth } from './auth-context';

export function PendingApprovalPage() {
  const { session, profile, refreshProfile, signOut } = useAuth();
  const [checking, setChecking] = useState(false);

  const isPreviouslyUpdated =
    profile !== null && profile.updated_at !== profile.created_at && !profile.active;

  const handleRefresh = async () => {
    setChecking(true);
    try {
      await refreshProfile();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-background px-4 py-8">
      <div className="absolute top-4 right-4">
        <ThemeToggle variant="segmented" />
      </div>
      <Card className="w-full max-w-md">
        <CardHeader className="items-center text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 border border-amber-200">
            {isPreviouslyUpdated ? (
              <ShieldAlert className="size-7" aria-hidden="true" />
            ) : (
              <Clock className="size-7" aria-hidden="true" />
            )}
          </div>
          <CardTitle className="mt-3 text-lg">
            {isPreviouslyUpdated ? 'Acesso Desativado' : 'Aguardando Aprovação'}
          </CardTitle>
          <CardDescription>
            {isPreviouslyUpdated
              ? 'Sua conta está desativada no momento. Entre em contato com um administrador da associação Água Viva Campo Novo.'
              : 'Seu cadastro foi recebido com sucesso e aguarda ativação por um administrador da associação Água Viva Campo Novo.'}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-3 text-center text-sm text-muted-foreground">
          <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5">
            <p className="text-xs text-muted-foreground">Conta autenticada</p>
            <p className="mt-0.5 font-medium text-foreground">
              {profile?.display_name ?? session?.user.email ?? 'Usuário'}
            </p>
            {session?.user.email && (
              <p className="text-xs text-muted-foreground">{session.user.email}</p>
            )}
          </div>
          <p className="text-xs">
            Por segurança, contas pendentes ou inativas não têm acesso aos dados comunitários até a
            aprovação.
          </p>
        </CardContent>

        <CardFooter className="flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={checking}
            onClick={handleRefresh}
          >
            <RefreshCw className={`size-4 ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />
            {checking ? 'Verificando...' : 'Verificar novamente'}
          </Button>
          <Button type="button" variant="destructive" className="w-full" onClick={() => void signOut()}>
            <LogOut className="size-4" aria-hidden="true" />
            Sair
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
