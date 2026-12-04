import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { WorkspacesPage } from './WorkspacesPage';
import { errorBody, mockApi, setCsrfCookie } from '../../test/fetchMock';
import { renderWithProviders } from '../../test/renderWithProviders';
import type { SessionResponse } from '../../lib/api/types';

const workspace = {
  id: 't1', name: 'Brokers Workspace', slug: 'brokers-workspace',
  role: 'OWNER', timezone: 'Asia/Kolkata', locale: 'en-IN',
};

const sessionWithoutWorkspace: SessionResponse = {
  userId: 'u1', email: 'user@example.com', fullName: 'Test User',
  activeTenantId: null, workspaces: [], csrfToken: 'test-csrf-token',
  expiresAt: '2026-11-29T10:00:00Z', workspaceRequired: true,
};

const sessionWithWorkspace: SessionResponse = {
  ...sessionWithoutWorkspace, activeTenantId: 't1', workspaces: [workspace], workspaceRequired: false,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WorkspacesPage', () => {
  it('lists workspaces and switches the server-side active workspace', async () => {
    setCsrfCookie();
    mockApi([
      { method: 'GET', url: '/auth/session', body: sessionWithoutWorkspace },
      { method: 'GET', url: '/workspaces', body: [workspace] },
      { method: 'POST', url: '/workspaces/t1/switch', body: sessionWithWorkspace },
    ]);
    const user = userEvent.setup();

    renderWithProviders(
      <Routes>
        <Route path="/workspaces" element={<WorkspacesPage />} />
        <Route path="/team" element={<div>Team screen</div>} />
      </Routes>,
      { route: '/workspaces' },
    );

    expect(await screen.findByText('Brokers Workspace')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Switch' }));

    expect(await screen.findByText('Team screen')).toBeInTheDocument();
  });

  it('creates a workspace after client-side validation', async () => {
    setCsrfCookie();
    let created = false;
    const { calls } = mockApi([
      { method: 'GET', url: '/auth/session', body: sessionWithoutWorkspace },
      { method: 'GET', url: '/workspaces', body: () => (created ? [workspace] : []) },
      { method: 'POST', url: '/workspaces', body: () => {
        created = true;
        return workspace;
      } },
    ]);
    const user = userEvent.setup();

    renderWithProviders(
      <Routes>
        <Route path="/workspaces" element={<WorkspacesPage />} />
      </Routes>,
      { route: '/workspaces' },
    );

    await user.type(screen.getByLabelText('Workspace name'), 'Brokers Workspace');
    await user.type(screen.getByLabelText('URL slug'), 'brokers-workspace');
    await user.click(screen.getByRole('button', { name: 'Create workspace' }));

    expect(await screen.findByText('Brokers Workspace')).toBeInTheDocument();
    expect(calls.some((call) => call.url.endsWith('/workspaces') && call.init?.method === 'POST')).toBe(true);
  });

  it('blocks an invalid slug before sending a request', async () => {
    const { calls } = mockApi([
      { method: 'GET', url: '/auth/session', body: sessionWithoutWorkspace },
      { method: 'GET', url: '/workspaces', body: [] },
      { ...errorBody('VALIDATION_FAILED', 'Request validation failed.', 400), method: 'POST', url: '/workspaces' },
    ]);
    const user = userEvent.setup();

    renderWithProviders(
      <Routes>
        <Route path="/workspaces" element={<WorkspacesPage />} />
      </Routes>,
      { route: '/workspaces' },
    );

    await user.type(screen.getByLabelText('Workspace name'), 'Brokers Workspace');
    await user.type(screen.getByLabelText('URL slug'), 'Bad Slug!');
    await user.click(screen.getByRole('button', { name: 'Create workspace' }));

    expect(await screen.findByText('Use lowercase letters, numbers and hyphens only.')).toBeInTheDocument();
    expect(calls.some((call) => call.init?.method === 'POST' && call.url.endsWith('/workspaces'))).toBe(false);
  });
});
