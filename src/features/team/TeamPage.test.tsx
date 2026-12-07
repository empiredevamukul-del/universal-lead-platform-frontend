import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TeamPage } from './TeamPage';
import { mockApi, setCsrfCookie } from '../../test/fetchMock';
import { renderWithProviders } from '../../test/renderWithProviders';
import type { SessionResponse } from '../../lib/api/types';

const session: SessionResponse = {
  userId: 'u1', email: 'owner@example.com', fullName: 'Owner',
  activeTenantId: 't1',
  workspaces: [{
    id: 't1', name: 'Brokers Workspace', slug: 'brokers-workspace',
    role: 'OWNER', timezone: 'Asia/Kolkata', locale: 'en-IN',
  }],
  csrfToken: 'test-csrf-token',
  expiresAt: '2026-11-29T10:00:00Z',
  workspaceRequired: false,
};

const member = {
  membershipId: 'm1', userId: 'u2', email: 'manager@example.com',
  fullName: 'Manager User', role: 'MANAGER', status: 'ACTIVE',
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('TeamPage', () => {
  it('lists members and lets an owner create an invitation', async () => {
    setCsrfCookie();
    const { calls } = mockApi([
      { method: 'GET', url: '/auth/session', body: session },
      { method: 'GET', url: '/members', body: [member] },
      { method: 'POST', url: '/members', body: {
        id: 'inv1', tenantId: 't1', email: 'new@example.com', role: 'EMPLOYEE',
        token: 'invite-token-123', expiresAt: '2026-11-30T10:00:00Z',
      } },
    ]);
    const user = userEvent.setup();

    renderWithProviders(<TeamPage />, { route: '/team' });

    expect(await screen.findByText('Manager User')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Email address'), 'new@example.com');
    await user.click(screen.getByRole('button', { name: 'Create invitation' }));

    expect(calls.some((call) => call.url.endsWith('/members') && call.init?.method === 'POST')).toBe(true);
    expect(await screen.findByText(/\/invitations\/accept\?token=invite-token-123/)).toBeInTheDocument();
    const openLink = screen.getByRole('link', { name: 'Open link' });
    expect(openLink.getAttribute('href')).toContain('/invitations/accept?token=invite-token-123');
  });

  it('hides management controls from employees', async () => {
    mockApi([
      { method: 'GET', url: '/auth/session', body: { ...session, workspaces: [{ ...session.workspaces[0]!, role: 'EMPLOYEE' }] } },
      { method: 'GET', url: '/members', body: [member] },
    ]);

    renderWithProviders(<TeamPage />, { route: '/team' });

    expect(await screen.findByText('Manager User')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create invitation' })).not.toBeInTheDocument();
  });
});
