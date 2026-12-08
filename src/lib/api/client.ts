import type { ApiErrorBody, CsrfResponse } from './types';

const API_BASE = '/api/v1';
const CSRF_HEADER = 'X-XSRF-TOKEN';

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

export async function getCsrfToken(): Promise<string> {
  if (csrfToken) {
    return csrfToken;
  }
  if (!csrfTokenRequest) {
    csrfTokenRequest = rawRequest<CsrfResponse>('/auth/csrf')
      .then((response) => {
        csrfToken = response.token;
        return response.token;
      })
      .finally(() => {
        csrfTokenRequest = null;
      });
  }
  return csrfTokenRequest;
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
