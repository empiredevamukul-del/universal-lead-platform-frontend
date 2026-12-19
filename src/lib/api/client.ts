import type { ApiErrorBody, CsrfResponse } from './types';

const API_BASE = '/api/v1';
const CSRF_COOKIE = 'XSRF-TOKEN';
const CSRF_HEADER = 'X-XSRF-TOKEN';

function readCookie(name: string): string | null {
  const match = document.cookie.split('; ').find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

let csrfToken: string | null = null;
let csrfTokenRequest: Promise<string> | null = null;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors: { field: string; message: string }[];
  readonly raw: ApiErrorBody;

  constructor(status: number, body: ApiErrorBody) {
    super(body.message || 'Request failed');
    this.name = 'ApiError';
    this.status = status;
    this.code = body.code || 'UNKNOWN_ERROR';
    this.fieldErrors = body.fieldErrors || [];
    this.raw = body;
  }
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
      const parsed = (await response.json()) as { error?: ApiErrorBody } & Partial<ApiErrorBody>;
      if (parsed.error) {
        body = parsed.error;
      } else if (parsed.code) {
        // Flat error bodies (e.g. DUPLICATE_LEAD with existing-lead fields).
        body = parsed as ApiErrorBody;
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

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

export async function fetchCsrfToken(): Promise<string> {
  const response = await rawRequest<CsrfResponse>('/auth/csrf');
  csrfToken = response.token;
  return response.token;
}

export async function getCsrfToken(): Promise<string> {
  // Prefer the raw XSRF-TOKEN cookie. The API may return a BREACH-masked token
  // in response bodies; the SPA must echo the raw cookie value in X-XSRF-TOKEN.
  const cookieToken = readCookie(CSRF_COOKIE);
  if (cookieToken) {
    csrfToken = cookieToken;
    return cookieToken;
  }
  if (csrfToken) {
    return csrfToken;
  }
  if (!csrfTokenRequest) {
    csrfTokenRequest = fetchCsrfToken()
      .finally(() => {
        csrfTokenRequest = null;
      });
  }
  return csrfTokenRequest;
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

export async function apiPut<T>(path: string, body?: unknown): Promise<T> {
  return csrfRequest<T>(path, 'PUT', body === undefined ? undefined : JSON.stringify(body));
}

export async function apiDelete<T>(path: string): Promise<T> {
  return csrfRequest<T>(path, 'DELETE');
}

async function errorFromResponse(response: Response): Promise<ApiError> {
  let body: ApiErrorBody = {
    code: 'UNKNOWN_ERROR',
    message: response.statusText || 'Request failed',
    fieldErrors: [],
    correlationId: 'unknown',
  };
  try {
    const parsed = (await response.json()) as { error?: ApiErrorBody } & ApiErrorBody;
    body = parsed.error ?? parsed;
  } catch {
    // Keep fallback for non-JSON responses.
  }
  return new ApiError(response.status, body);
}

export async function apiGetBlob(path: string): Promise<Blob> {
  const response = await fetch(`${API_BASE}${path}`, { credentials: 'include' });
  if (!response.ok) {
    throw await errorFromResponse(response);
  }
  return response.blob();
}

export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { [CSRF_HEADER]: csrfToken },
    body: formData,
    credentials: 'include',
  });
  if (!response.ok) {
    throw await errorFromResponse(response);
  }
  return (await response.json()) as T;
}

export interface DownloadResult {
  blob: Blob | null;
  job: { id: string; status: string; rowCount: number; createdAt: string; error?: string | null } | null;
}

/** POST that returns either an Excel blob or a 202 background-job JSON body. */
export async function apiPostForDownload(path: string, body?: unknown): Promise<DownloadResult> {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { [CSRF_HEADER]: csrfToken, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'include',
  });
  if (!response.ok) {
    throw await errorFromResponse(response);
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    const job = (await response.json()) as DownloadResult['job'];
    return { blob: null, job };
  }
  return { blob: await response.blob(), job: null };
}
