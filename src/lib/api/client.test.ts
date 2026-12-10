import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiGet, apiPatch, apiPost, setCsrfToken } from './client';
import { clearCsrfCookie, errorBody, mockApi, setCsrfCookie, type RecordedCall } from '../../test/fetchMock';

afterEach(() => {
  setCsrfToken(null);
  clearCsrfCookie();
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

  it('refreshes the CSRF token and retries a rejected mutation once', async () => {
    setCsrfCookie('stale-csrf-token');
    const { calls } = mockApi([
      { method: 'GET', url: '/auth/csrf', body: { token: 'fresh-csrf-token' } },
      {
        method: 'POST',
        url: '/workspaces',
        status: (_call, index) => (index === 0 ? 403 : 201),
        body: (_call: RecordedCall, index: number) => (index === 0
          ? { error: { code: 'CSRF_INVALID', message: 'CSRF token is invalid.', fieldErrors: [], correlationId: 'test' } }
          : { id: 'w1' }),
      },
    ]);

    const result = await apiPost<{ id: string }>('/workspaces', { name: 'Test' });

    expect(result.id).toBe('w1');
    const posts = calls.filter((call) => call.init?.method === 'POST');
    expect(posts).toHaveLength(2);
    expect((posts[0]?.init?.headers as Headers).get('X-XSRF-TOKEN')).toBe('stale-csrf-token');
    expect((posts[1]?.init?.headers as Headers).get('X-XSRF-TOKEN')).toBe('fresh-csrf-token');
    expect(calls.some((call) => call.url.endsWith('/auth/csrf'))).toBe(true);
  });

  it('does not retry a 403 that is not a CSRF rejection', async () => {
    setCsrfCookie();
    const { calls } = mockApi([
      { ...errorBody('INVITATION_EMAIL_MISMATCH', 'This invitation belongs to another email.', 403), method: 'POST', url: '/invitations/t1/accept' },
    ]);

    await expect(apiPost('/invitations/t1/accept')).rejects.toBeInstanceOf(ApiError);
    expect(calls.filter((call) => call.init?.method === 'POST')).toHaveLength(1);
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
