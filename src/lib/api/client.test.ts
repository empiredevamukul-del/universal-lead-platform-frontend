import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiGet, apiPatch, apiPost, setCsrfToken } from './client';
import { errorBody, mockApi } from '../../test/fetchMock';

afterEach(() => {
  setCsrfToken(null);
  vi.unstubAllGlobals();
});

describe('API client', () => {
  it('sends credentials and parses successful responses', async () => {
    const { calls } = mockApi([{ method: 'GET', url: '/auth/session', body: { userId: 'u1' } }]);

    const result = await apiGet<{ userId: string }>('/auth/session');

    expect(result.userId).toBe('u1');
    expect(calls[0]?.init?.credentials).toBe('include');
  });

  it('fetches the masked CSRF token once and attaches it to mutating requests', async () => {
    const { calls } = mockApi([
      { method: 'GET', url: '/auth/csrf', body: { token: 'masked-csrf-token' } },
      { method: 'POST', url: '/workspaces', body: { id: 'w1' } },
      { method: 'PATCH', url: '/members/m1', body: { id: 'm1' } },
    ]);

    await apiPost('/workspaces', { name: 'Test' });
    await apiPatch('/members/m1', { action: 'ADMIN' });

    expect(calls.filter((call) => call.url.endsWith('/auth/csrf'))).toHaveLength(1);
    expect((calls[1]?.init?.headers as Headers).get('X-XSRF-TOKEN')).toBe('masked-csrf-token');
    expect((calls[2]?.init?.headers as Headers).get('X-XSRF-TOKEN')).toBe('masked-csrf-token');
    expect(calls[1]?.init?.body).toBe(JSON.stringify({ name: 'Test' }));
  });

  it('uses a CSRF token supplied by the session bootstrap', async () => {
    setCsrfToken('session-csrf-token');
    const { calls } = mockApi([{ method: 'POST', url: '/workspaces', body: { id: 'w1' } }]);

    await apiPost('/workspaces', { name: 'Test' });

    expect(calls).toHaveLength(1);
    expect((calls[0]?.init?.headers as Headers).get('X-XSRF-TOKEN')).toBe('session-csrf-token');
  });

  it('throws a typed ApiError with server field errors', async () => {
    setCsrfToken('test-csrf-token');
    mockApi([{ ...errorBody('VALIDATION_FAILED', 'Request validation failed.', 400, [
      { field: 'slug', message: 'Invalid slug' },
    ]), method: 'POST', url: '/workspaces' }]);

    let caught: unknown;
    try {
      await apiPost('/workspaces', {});
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    const apiError = caught as ApiError;
    expect(apiError.status).toBe(400);
    expect(apiError.code).toBe('VALIDATION_FAILED');
    expect(apiError.fieldErrors[0]?.field).toBe('slug');
  });
});
