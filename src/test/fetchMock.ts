import { vi } from 'vitest';

export interface MockRoute {
  method: string;
  url: string | RegExp;
  status?: number | ((call: RecordedCall, matchIndex: number) => number);
  body?: unknown | ((call: RecordedCall, matchIndex: number) => unknown);
}

export interface RecordedCall {
  url: string;
  init?: RequestInit;
}

function jsonResponse(status: number, body: unknown): Response {
  const payload = JSON.stringify(body);
  const headers = new Headers({ 'content-type': 'application/json' });
  headers.set('content-length', payload.length.toString());
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: '',
    headers,
    json: async () => body,
  } as unknown as Response;
}

export function mockApi(routes: MockRoute[]): { calls: RecordedCall[]; fetchMock: ReturnType<typeof vi.fn> } {
  const calls: RecordedCall[] = [];
  const matchCounts = new Map<MockRoute, number>();
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    const method = (init?.method ?? 'GET').toUpperCase();
    const route = routes.find((candidate) =>
      candidate.method.toUpperCase() === method
      && (typeof candidate.url === 'string' ? url.endsWith(candidate.url) : candidate.url.test(url)));

    if (!route) {
      return jsonResponse(404, {
        error: {
          code: 'NO_MOCK',
          message: `No mocked response for ${method} ${url}`,
          fieldErrors: [],
          correlationId: 'test-correlation',
        },
      });
    }
    const matchIndex = matchCounts.get(route) ?? 0;
    matchCounts.set(route, matchIndex + 1);

    const currentCall = calls[calls.length - 1]!;
    const body = typeof route.body === 'function'
      ? (route.body as (call: RecordedCall, index: number) => unknown)(currentCall, matchIndex)
      : route.body ?? {};
    const status = typeof route.status === 'function'
      ? (route.status as (call: RecordedCall, index: number) => number)(currentCall, matchIndex)
      : route.status ?? 200;
    return jsonResponse(status, body);
  });

  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
}

export function errorBody(code: string, message: string, status: number, fieldErrors: { field: string; message: string }[] = []) {
  return { status, body: { error: { code, message, fieldErrors, correlationId: 'test-correlation' } } };
}

export function setCsrfCookie(token = 'test-csrf-token') {
  document.cookie = `XSRF-TOKEN=${token}; path=/`;
}

export function clearCsrfCookie() {
  document.cookie = 'XSRF-TOKEN=; Max-Age=0; path=/';
}
