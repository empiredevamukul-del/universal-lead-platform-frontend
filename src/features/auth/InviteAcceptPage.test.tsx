import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { InviteAcceptPage } from './InviteAcceptPage';
import { errorBody, mockApi, setCsrfCookie } from '../../test/fetchMock';
import { renderWithProviders } from '../../test/renderWithProviders';
import type { InvitationPreviewResponse, SessionResponse } from '../../lib/api/types';

const inviteToken = 'invite-token-123';
const inviteRoute = `/invitations/accept?token=${inviteToken}`;

const preview: InvitationPreviewResponse = {
  invitationId: 'inv1',
  tenantId: 't2',
  workspaceName: 'Acme Realty',
  workspaceSlug: 'acme-realty',
  email: 'invitee@example.com',
  role: 'MANAGER',
  expiresAt: '2099-01-01T10:00:00Z',
};

const inviteeSession: SessionResponse = {
  userId: 'u2',
  email: 'invitee@example.com',
  fullName: 'Invitee User',
  activeTenantId: 't1',
  workspaces: [{
    id: 't1', name: 'Personal Workspace', slug: 'personal',
    role: 'OWNER', timezone: 'Asia/Kolkata', locale: 'en-IN',
  }],
  csrfToken: 'test-csrf-token',
  expiresAt: '2099-01-01T10:00:00Z',
  workspaceRequired: false,
};

const switchedSession: SessionResponse = {
  ...inviteeSession,
  activeTenantId: 't2',
  workspaces: [
    ...inviteeSession.workspaces,
    {
      id: 't2', name: 'Acme Realty', slug: 'acme-realty',
      role: 'MANAGER', timezone: 'Asia/Kolkata', locale: 'en-IN',
    },
  ],
};

const member = {
  membershipId: 'm1',
  userId: 'u2',
  email: 'invitee@example.com',
  fullName: 'Invitee User',
  role: 'MANAGER',
  status: 'ACTIVE',
};

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/invitations/accept" element={<InviteAcceptPage />} />
      <Route path="/login" element={<div>Login screen</div>} />
      <Route path="/register" element={<div>Register screen</div>} />
      <Route path="/team" element={<div>Team screen</div>} />
      <Route path="/workspaces" element={<div>Workspaces screen</div>} />
    </Routes>,
    { route: inviteRoute },
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('InviteAcceptPage', () => {
  it('previews the invitation publicly and prompts anonymous users to log in', async () => {
    mockApi([
      { ...errorBody('AUTHENTICATION_REQUIRED', 'Authentication is required.', 401), method: 'GET', url: '/auth/session' },
      { method: 'GET', url: `/invitations/${inviteToken}`, body: preview },
    ]);

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Acme Realty' })).toBeInTheDocument();
    expect(screen.getByText('invitee@example.com')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log in to accept' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create an account' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept invitation' })).not.toBeInTheDocument();
  });

  it('accepts the invitation and switches to the invited workspace', async () => {
    setCsrfCookie();
    const { calls } = mockApi([
      { method: 'GET', url: '/auth/session', body: inviteeSession },
      { method: 'GET', url: `/invitations/${inviteToken}`, body: preview },
      { method: 'POST', url: `/invitations/${inviteToken}/accept`, body: member },
      { method: 'POST', url: '/workspaces/t2/switch', body: switchedSession },
    ]);
    const user = userEvent.setup();

    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Accept invitation' }));

    expect(await screen.findByText('Team screen')).toBeInTheDocument();
    expect(calls.some((call) =>
      call.url.endsWith(`/invitations/${inviteToken}/accept`) && call.init?.method === 'POST')).toBe(true);
    expect(calls.some((call) =>
      call.url.endsWith('/workspaces/t2/switch') && call.init?.method === 'POST')).toBe(true);
  });

  it('asks a mismatched user to log in with the invited email', async () => {
    const otherSession: SessionResponse = {
      ...inviteeSession,
      email: 'owner@example.com',
      fullName: 'Owner User',
    };
    mockApi([
      { method: 'GET', url: '/auth/session', body: otherSession },
      { method: 'GET', url: `/invitations/${inviteToken}`, body: preview },
    ]);

    renderPage();

    expect(await screen.findByText(/This invitation belongs to invitee@example.com/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept invitation' })).not.toBeInTheDocument();
  });

  it('explains that the invitee must create an account first', async () => {
    setCsrfCookie();
    mockApi([
      { method: 'GET', url: '/auth/session', body: inviteeSession },
      { method: 'GET', url: `/invitations/${inviteToken}`, body: preview },
      { ...errorBody('USER_NOT_REGISTERED', 'No account is registered for this email.', 422), method: 'POST', url: `/invitations/${inviteToken}/accept` },
    ]);
    const user = userEvent.setup();

    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Accept invitation' }));

    expect(await screen.findByText(/No account exists for invitee@example.com/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create account' })).toBeInTheDocument();
  });

  it('shows a clear message when the invitation does not exist', async () => {
    mockApi([
      { ...errorBody('AUTHENTICATION_REQUIRED', 'Authentication is required.', 401), method: 'GET', url: '/auth/session' },
      { ...errorBody('INVITATION_NOT_FOUND', 'Invitation not found.', 404), method: 'GET', url: `/invitations/${inviteToken}` },
    ]);

    renderPage();

    expect(await screen.findByText('This invitation link is invalid or has expired.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('reports an expired invitation without offering to accept it', async () => {
    mockApi([
      { method: 'GET', url: '/auth/session', body: inviteeSession },
      { method: 'GET', url: `/invitations/${inviteToken}`, body: { ...preview, expiresAt: '2020-01-01T10:00:00Z' } },
    ]);

    renderPage();

    expect(await screen.findByText(/This invitation has expired/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept invitation' })).not.toBeInTheDocument();
  });
});
