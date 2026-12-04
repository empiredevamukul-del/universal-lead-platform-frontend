import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { App } from './App';
import { errorBody, mockApi } from '../test/fetchMock';
import { renderWithProviders } from '../test/renderWithProviders';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('App routing', () => {
  it('redirects unauthenticated users from protected routes to login', async () => {
    mockApi([
      { ...errorBody('AUTHENTICATION_REQUIRED', 'Authentication is required.', 401), method: 'GET', url: '/auth/session' },
    ]);

    renderWithProviders(<App />, { route: '/team' });

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });
});
