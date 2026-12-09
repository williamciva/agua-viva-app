import {
  CalendarRange,
  Droplets,
  FileSpreadsheet,
  Home,
  LogOut,
  ScrollText,
  Settings,
  Shield,
  Users,
  Wallet,
} from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-context';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/services/supabase';

interface NavItem {
  readonly to: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: typeof Home;
  readonly end?: boolean;
}

const MAIN_NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Dashboard', shortLabel: 'Início', icon: Home, end: true },
  { to: '/periodos', label: 'Períodos', shortLabel: 'Períodos', icon: CalendarRange },
  { to: '/contabilidade', label: 'Contabilidade', shortLabel: 'Contas', icon: Wallet },
  { to: '/socios', label: 'Sócios', shortLabel: 'Sócios', icon: FileSpreadsheet },
];

const ADMIN_NAV_ITEMS: readonly NavItem[] = [
  { to: '/admin/usuarios', label: 'Usuários', shortLabel: 'Admin', icon: Users },
  { to: '/admin/configuracoes', label: 'Configurações', shortLabel: 'Config', icon: Settings },
  { to: '/admin/auditoria', label: 'Auditoria', shortLabel: 'Logs', icon: ScrollText },
];

function getRoleBadgeLabel(role: UserRole | null): string {
  switch (role) {
    case 'super_admin':
      return 'Super Admin';
    case 'admin':
      return 'Admin';
    default:
      return 'Usuário';
  }
}

export function AppShell() {
  const { profile, role, isAdmin, signOut } = useAuth();

  const mobileNavItems: readonly NavItem[] = isAdmin
    ? [...MAIN_NAV_ITEMS, { to: '/admin/usuarios', label: 'Admin', shortLabel: 'Admin', icon: Shield }]
    : MAIN_NAV_ITEMS;

  return (
    <div className="min-h-dvh bg-background text-foreground md:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-dvh md:w-64 md:shrink-0 md:flex-col md:border-r md:border-border md:bg-card">
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
            <Droplets className="size-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight">Água Viva</p>
            <p className="truncate text-xs text-muted-foreground">Campo Novo</p>
          </div>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4" aria-label="Navegação principal">
          <div className="space-y-1">
            {MAIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-secondary text-secondary-foreground'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )
                  }
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </div>

          {isAdmin && (
            <div className="space-y-1">
              <p className="px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Administração
              </p>
              {ADMIN_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-secondary text-secondary-foreground'
                          : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                      )
                    }
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          )}
        </nav>

        <div className="space-y-3 border-t border-border p-4">
          <ThemeToggle variant="segmented" />
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{profile?.display_name ?? 'Usuário'}</p>
              <p className="truncate text-xs text-muted-foreground">{profile?.email}</p>
            </div>
            <Badge variant={role === 'super_admin' ? 'default' : 'secondary'}>
              {getRoleBadgeLabel(role)}
            </Badge>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => void signOut()}
          >
            <LogOut className="size-4" aria-hidden="true" />
            Sair
          </Button>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
        {/* Mobile top header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-border bg-card/95 px-4 py-3 backdrop-blur md:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Droplets className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight">Água Viva Campo Novo</p>
              <p className="truncate text-xs text-muted-foreground">
                {profile?.display_name ?? 'Usuário'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <ThemeToggle variant="compact" />
            <Badge variant={role === 'super_admin' ? 'default' : 'secondary'}>
              {getRoleBadgeLabel(role)}
            </Badge>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Sair"
              onClick={() => void signOut()}
            >
              <LogOut className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 sm:px-8 md:py-8 md:pb-12">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navegação inferior"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div
          className={cn(
            'grid h-16 items-center',
            mobileNavItems.length === 5 ? 'grid-cols-5' : 'grid-cols-4',
          )}
        >
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-11 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition-colors',
                    isActive ? 'text-primary' : 'text-muted-foreground',
                  )
                }
              >
                <Icon className="size-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.shortLabel}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
