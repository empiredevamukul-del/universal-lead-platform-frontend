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

export async function fetchCsrfToken(): Promise<string> {
  const response = await rawRequest<CsrfResponse>('/auth/csrf');
  return response.token;
}

export async function getCsrfToken(): Promise<string> {
  return readCookie(CSRF_COOKIE) ?? fetchCsrfToken();
}

function isCsrfRejection(error: unknown): boolean {
  return error instanceof ApiError
    && error.status === 403
    && (error.code.toUpperCase().includes('CSRF') || error.message.toLowerCase().includes('csrf'));
}

async function csrfRequest<T>(path: string, method: string, body?: string): Promise<T> {
  const send = (token: string) => rawRequest<T>(path, {
    method,
    headers: { [CSRF_HEADER]: token },
    body,
  });

  try {
    return await send(await getCsrfToken());
  } catch (error) {
    if (!isCsrfRejection(error)) {
      throw error;
    }
    // The cached cookie token was rejected (for example after a session
    // rotation). Fetch a fresh token and retry the mutation once.
    return send(await fetchCsrfToken());
  }
}

export async function apiGet<T>(path: string): Promise<T> {
  return rawRequest<T>(path);
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return csrfRequest<T>(path, 'POST', body === undefined ? undefined : JSON.stringify(body));
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  return csrfRequest<T>(path, 'PATCH', JSON.stringify(body));
}

export async function apiDelete<T>(path: string): Promise<T> {
  return csrfRequest<T>(path, 'DELETE');
}
