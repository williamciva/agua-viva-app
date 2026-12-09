import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { PhasePlaceholderPage } from '@/components/shared/PhasePlaceholderPage';
import { AuthProvider } from '@/features/auth/AuthContext';
import { LoginPage } from '@/features/auth/LoginPage';
import { PendingApprovalPage } from '@/features/auth/PendingApprovalPage';
import {
  RequireActiveUser,
  RequireAdmin,
  RequireGuest,
  RequirePendingAuth,
} from '@/features/auth/RouteGuards';
import { MemberDetailPage } from '@/features/members/MemberDetailPage';
import { MembersPage } from '@/features/members/MembersPage';
import { PeriodDetailPage } from '@/features/periods/PeriodDetailPage';
import { PeriodsPage } from '@/features/periods/PeriodsPage';
import { UsersPage } from '@/features/users/UsersPage';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<RequireGuest />}>
            <Route path="/login" element={<LoginPage />} />
          </Route>

          <Route element={<RequirePendingAuth />}>
            <Route path="/aguardando-aprovacao" element={<PendingApprovalPage />} />
          </Route>

          <Route element={<RequireActiveUser />}>
            <Route element={<AppShell />}>
              <Route
                path="/"
                element={
                  <PhasePlaceholderPage
                    title="Dashboard"
                    description="KPIs mensais, gráficos de evolução de custos, consumo, tarifa e card Minhas Unidades."
                    phaseLabel="Fase 5"
                  />
                }
              />
              <Route path="/periodos" element={<PeriodsPage />} />
              <Route path="/periodos/:periodId" element={<PeriodDetailPage />} />
              <Route
                path="/contabilidade"
                element={
                  <PhasePlaceholderPage
                    title="Contabilidade"
                    description="Extrato de cobranças, baixas totais/parciais com comprovantes, lançamentos manuais, estornos, CSV e WhatsApp."
                    phaseLabel="Fase 4"
                  />
                }
              />
              <Route path="/socios" element={<MembersPage />} />
              <Route path="/socios/:memberId" element={<MemberDetailPage />} />

              <Route element={<RequireAdmin />}>
                <Route path="/admin/usuarios" element={<UsersPage />} />
                <Route
                  path="/admin/configuracoes"
                  element={
                    <PhasePlaceholderPage
                      title="Configurações"
                      description="Chave PIX, nome da associação, prazo padrão de vencimento (edição exclusiva Super Admin) e exportação CSV."
                      phaseLabel="Fase 4"
                    />
                  }
                />
                <Route
                  path="/admin/auditoria"
                  element={
                    <PhasePlaceholderPage
                      title="Auditoria"
                      description="Trilha cronológica imutável (append-only) de todas as ações críticas."
                      phaseLabel="Fase 4"
                    />
                  }
                />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
