import { Droplets } from 'lucide-react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './auth-context';

function FullScreenLoading() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background text-muted-foreground">
      <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Droplets className="size-6 animate-pulse" aria-hidden="true" />
      </div>
      <p className="text-sm font-medium">Carregando...</p>
    </div>
  );
}

export function RequireGuest() {
  const { loading, session, isActive } = useAuth();
  if (loading) {
    return <FullScreenLoading />;
  }
  if (session !== null) {
    return <Navigate to={isActive ? '/' : '/aguardando-aprovacao'} replace />;
  }
  return <Outlet />;
}

export function RequirePendingAuth() {
  const { loading, session, isActive } = useAuth();
  if (loading) {
    return <FullScreenLoading />;
  }
  if (session === null) {
    return <Navigate to="/login" replace />;
  }
  if (isActive) {
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
}

export function RequireActiveUser() {
  const { loading, session, isActive } = useAuth();
  if (loading) {
    return <FullScreenLoading />;
  }
  if (session === null) {
    return <Navigate to="/login" replace />;
  }
  if (!isActive) {
    return <Navigate to="/aguardando-aprovacao" replace />;
  }
  return <Outlet />;
}

export function RequireAdmin() {
  const { loading, session, isActive, isAdmin } = useAuth();
  if (loading) {
    return <FullScreenLoading />;
  }
  if (session === null) {
    return <Navigate to="/login" replace />;
  }
  if (!isActive) {
    return <Navigate to="/aguardando-aprovacao" replace />;
  }
  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
}
