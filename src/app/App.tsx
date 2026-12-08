import type { ReactNode } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { LoadingView } from '../components/StateViews';
import { AuditPage } from '../features/audit/AuditPage';
import { InviteAcceptPage } from '../features/auth/InviteAcceptPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { LeadDetailPage } from '../features/leads/LeadDetailPage';
import { LeadsPage } from '../features/leads/LeadsPage';
import { AssignmentRulesPage } from '../features/settings/AssignmentRulesPage';
import { IntegrationsPage } from '../features/settings/IntegrationsPage';
import { LeadSourcesPage } from '../features/settings/LeadSourcesPage';
import { LeadStatusesPage } from '../features/settings/LeadStatusesPage';
import { TeamPage } from '../features/team/TeamPage';
import { WorkspacesPage } from '../features/workspaces/WorkspacesPage';
import { useAuth } from './authContext';

function ProtectedRoute({ children }: { children?: ReactNode }) {
  const { session, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingView label="Checking your session…" />;
  }
  if (!session) {
    return <Navigate to="/login" replace />;
  }
  return children ?? <Outlet />;
}

function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { session, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingView label="Checking your session…" />;
  }
  if (session) {
    return <Navigate to="/workspaces" replace />;
  }
  return children;
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/workspaces" replace />} />
      <Route path="/login" element={<PublicOnlyRoute><LoginPage /></PublicOnlyRoute>} />
      <Route path="/register" element={<PublicOnlyRoute><RegisterPage /></PublicOnlyRoute>} />
      <Route path="/invitations/accept" element={<ProtectedRoute><InviteAcceptPage /></ProtectedRoute>} />
      <Route element={<ProtectedRoute><AppShell><Outlet /></AppShell></ProtectedRoute>}>
        <Route path="/workspaces" element={<WorkspacesPage />} />
        <Route path="/team" element={<TeamPage />} />
        <Route path="/leads" element={<LeadsPage />} />
        <Route path="/leads/:leadId" element={<LeadDetailPage />} />
        <Route path="/assignment-rules" element={<AssignmentRulesPage />} />
        <Route path="/integrations" element={<IntegrationsPage />} />
        <Route path="/settings/lead-sources" element={<LeadSourcesPage />} />
        <Route path="/settings/lead-statuses" element={<LeadStatusesPage />} />
        <Route path="/audit" element={<AuditPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/workspaces" replace />} />
    </Routes>
  );
}
