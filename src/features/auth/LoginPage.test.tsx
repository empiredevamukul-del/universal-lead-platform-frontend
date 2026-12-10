import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { LoginPage } from './LoginPage';
import { errorBody, mockApi } from '../../test/fetchMock';
import { renderWithProviders } from '../../test/renderWithProviders';
import type { SessionResponse } from '../../lib/api/types';

const session: SessionResponse = {
  userId: 'u1',
  email: 'user@example.com',
  fullName: 'Test User',
  activeTenantId: 't1',
  workspaces: [{
    id: 't1', name: 'Brokers Workspace', slug: 'brokers-workspace',
    role: 'OWNER', timezone: 'Asia/Kolkata', locale: 'en-IN',
  }],
  csrfToken: 'csrf-from-cookie',
  expiresAt: '2026-11-29T10:00:00Z',
  workspaceRequired: false,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LoginPage', () => {
  it('logs in, stores the session and navigates to the active workspace', async () => {
    const { calls } = mockApi([
      { ...errorBody('AUTHENTICATION_REQUIRED', 'Authentication is required.', 401), method: 'GET', url: '/auth/session' },
      { method: 'GET', url: '/auth/csrf', body: { token: 'csrf-from-endpoint' } },
      { method: 'POST', url: '/auth/login', body: session },
    ]);
    const user = userEvent.setup();

    renderWithProviders(
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/team" element={<div>Team screen</div>} />
      </Routes>,
    );

    await user.type(screen.getByLabelText('Email address'), 'user@example.com');
    await user.type(screen.getByLabelText('Password'), 'correct-password');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Team screen')).toBeInTheDocument();
    const loginCall = calls.find((call) => call.url.endsWith('/auth/login'));
    expect((loginCall?.init?.headers as Headers).get('X-XSRF-TOKEN')).toBe('csrf-from-endpoint');
  });

  it('shows the server error when credentials are rejected', async () => {
    mockApi([
      { ...errorBody('AUTHENTICATION_REQUIRED', 'Authentication is required.', 401), method: 'GET', url: '/auth/session' },
      { method: 'GET', url: '/auth/csrf', body: { token: 'csrf-from-endpoint' } },
      { ...errorBody('AUTHENTICATION_FAILED', 'Invalid email or password.', 401), method: 'POST', url: '/auth/login' },
    ]);
    const user = userEvent.setup();

    renderWithProviders(
      <Routes>
        <Route path="/" element={<LoginPage />} />
      </Routes>,
    );

    await user.type(screen.getByLabelText('Email address'), 'user@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Invalid email or password.')).toBeInTheDocument();
  });

  it('validates the form before calling the API', async () => {
    const { calls } = mockApi([
      { ...errorBody('AUTHENTICATION_REQUIRED', 'Authentication is required.', 401), method: 'GET', url: '/auth/session' },
    ]);
    const user = userEvent.setup();

    renderWithProviders(
      <Routes>
        <Route path="/" element={<LoginPage />} />
      </Routes>,
    );

    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Email is required.')).toBeInTheDocument();
    expect(calls.some((call) => call.url.endsWith('/auth/login'))).toBe(false);
  });
});
