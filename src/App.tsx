import { Droplets } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { AuthProvider } from '@/features/auth/AuthContext';
import { LoginPage } from '@/features/auth/LoginPage';
import { PendingApprovalPage } from '@/features/auth/PendingApprovalPage';
import {
  RequireActiveUser,
  RequireAdmin,
  RequireGuest,
  RequirePendingAuth,
} from '@/features/auth/RouteGuards';

const DashboardPage = lazy(() =>
  import('@/features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const PeriodsPage = lazy(() =>
  import('@/features/periods/PeriodsPage').then((m) => ({ default: m.PeriodsPage })),
);
const PeriodDetailPage = lazy(() =>
  import('@/features/periods/PeriodDetailPage').then((m) => ({ default: m.PeriodDetailPage })),
);
const LedgerPage = lazy(() =>
  import('@/features/ledger/LedgerPage').then((m) => ({ default: m.LedgerPage })),
);
const MembersPage = lazy(() =>
  import('@/features/members/MembersPage').then((m) => ({ default: m.MembersPage })),
);
const MemberDetailPage = lazy(() =>
  import('@/features/members/MemberDetailPage').then((m) => ({ default: m.MemberDetailPage })),
);
const UsersPage = lazy(() =>
  import('@/features/users/UsersPage').then((m) => ({ default: m.UsersPage })),
);
const SettingsPage = lazy(() =>
  import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const AuditPage = lazy(() =>
  import('@/features/audit/AuditPage').then((m) => ({ default: m.AuditPage })),
);

function RouteLoadingFallback() {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center gap-2 text-muted-foreground">
      <Droplets className="size-6 animate-pulse text-primary" aria-hidden="true" />
      <p className="text-sm">Carregando tela...</p>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            <Route element={<RequireGuest />}>
              <Route path="/login" element={<LoginPage />} />
            </Route>

            <Route element={<RequirePendingAuth />}>
              <Route path="/aguardando-aprovacao" element={<PendingApprovalPage />} />
            </Route>

            <Route element={<RequireActiveUser />}>
              <Route element={<AppShell />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/periodos" element={<PeriodsPage />} />
                <Route path="/periodos/:periodId" element={<PeriodDetailPage />} />
                <Route path="/contabilidade" element={<LedgerPage />} />
                <Route path="/socios" element={<MembersPage />} />
                <Route path="/socios/:memberId" element={<MemberDetailPage />} />

                <Route element={<RequireAdmin />}>
                  <Route path="/admin/usuarios" element={<UsersPage />} />
                  <Route path="/admin/configuracoes" element={<SettingsPage />} />
                  <Route path="/admin/auditoria" element={<AuditPage />} />
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}
