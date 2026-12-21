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
import { AttendancePage } from '../features/attendance/AttendancePage';
import { ClientDetailPage } from '../features/clients/ClientDetailPage';
import { ClientsPage } from '../features/clients/ClientsPage';
import { EmailMarketingPage } from '../features/emailmarketing/EmailMarketingPage';
import { FollowUpsPage } from '../features/followups/FollowUpsPage';
import { PerformanceMarketingPage } from '../features/marketing/PerformanceMarketingPage';
import { SocialMediaPage } from '../features/marketing/SocialMediaPage';
import { CaPartnerDetailPage } from '../features/capartners/CaPartnerDetailPage';
import { CaPartnersPage } from '../features/capartners/CaPartnersPage';
import { PublicCardPage } from '../features/visitingcards/PublicCardPage';
import { VisitingCardsPage } from '../features/visitingcards/VisitingCardsPage';
import { WhatsAppAutomationsPage } from '../features/whatsapp/WhatsAppAutomationsPage';
import { WhatsAppInboxPage } from '../features/whatsapp/WhatsAppInboxPage';
import { WhatsAppSettingsPage } from '../features/whatsapp/WhatsAppSettingsPage';
import { WhatsAppTemplatesPage } from '../features/whatsapp/WhatsAppTemplatesPage';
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
      <Route path="/invitations/accept" element={<InviteAcceptPage />} />
      <Route path="/card/:slug" element={<PublicCardPage />} />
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
        <Route path="/follow-ups" element={<FollowUpsPage />} />
        <Route path="/clients" element={<ClientsPage />} />
        <Route path="/clients/:clientId" element={<ClientDetailPage />} />
        <Route path="/performance-marketing" element={<PerformanceMarketingPage />} />
        <Route path="/social-media" element={<SocialMediaPage />} />
        <Route path="/email-marketing" element={<EmailMarketingPage />} />
        <Route path="/attendance" element={<AttendancePage />} />
        <Route path="/ca-partners" element={<CaPartnersPage />} />
        <Route path="/ca-partners/:partnerId" element={<CaPartnerDetailPage />} />
        <Route path="/visiting-cards" element={<VisitingCardsPage />} />
        <Route path="/whatsapp/inbox" element={<WhatsAppInboxPage />} />
        <Route path="/whatsapp/settings" element={<WhatsAppSettingsPage />} />
        <Route path="/whatsapp/templates" element={<WhatsAppTemplatesPage />} />
        <Route path="/whatsapp/automations" element={<WhatsAppAutomationsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/workspaces" replace />} />
    </Routes>
  );
}
