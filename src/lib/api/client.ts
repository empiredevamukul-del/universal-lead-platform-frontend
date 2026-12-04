import type { ApiErrorBody, CsrfResponse } from './types';

const API_BASE = '/api/v1';
const CSRF_COOKIE = 'XSRF-TOKEN';
const CSRF_HEADER = 'X-XSRF-TOKEN';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors: { field: string; message: string }[];

  constructor(status: number, body: ApiErrorBody) {
    super(body.message || 'Request failed');
    this.name = 'ApiError';
    this.status = status;
    this.code = body.code || 'UNKNOWN_ERROR';
    this.fieldErrors = body.fieldErrors || [];
  }
}

function readCookie(name: string): string | null {
  const match = document.cookie.split('; ').find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

async function rawRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    let body: ApiErrorBody = {
      code: 'UNKNOWN_ERROR',
      message: response.statusText || 'Request failed',
      fieldErrors: [],
      correlationId: 'unknown',
    };
    try {
      const parsed = (await response.json()) as { error?: ApiErrorBody };
      if (parsed.error) {
        body = parsed.error;
      }
    } catch {
      // Keep the fallback error when the server response is not JSON.
    }
    throw new ApiError(response.status, body);
  }

  if (response.status === 204 || response.headers.get('content-length') === '0') {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export async function getCsrfToken(): Promise<string> {
  const existing = readCookie(CSRF_COOKIE);
  if (existing) {
    return existing;
  }
  const response = await rawRequest<CsrfResponse>('/auth/csrf');
  return response.token;
}

export async function apiGet<T>(path: string): Promise<T> {
  return rawRequest<T>(path);
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  const csrfToken = await getCsrfToken();
  return rawRequest<T>(path, {
    method: 'POST',
    headers: { [CSRF_HEADER]: csrfToken },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  const csrfToken = await getCsrfToken();
  return rawRequest<T>(path, {
    method: 'PATCH',
    headers: { [CSRF_HEADER]: csrfToken },
    body: JSON.stringify(body),
  });
}

export async function apiDelete<T>(path: string): Promise<T> {
  const csrfToken = await getCsrfToken();
  return rawRequest<T>(path, {
    method: 'DELETE',
    headers: { [CSRF_HEADER]: csrfToken },
  });
}
