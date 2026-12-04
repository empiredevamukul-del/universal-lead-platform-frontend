import { apiDelete, apiGet, apiPost } from './client';
import type { CsrfResponse, SessionResponse, UserResponse } from './types';

export interface RegisterRequestLike {
  email: string;
  fullName: string;
  password: string;
}

export const authApi = {
  session: () => apiGet<SessionResponse>('/auth/session'),
  csrf: () => apiGet<CsrfResponse>('/auth/csrf'),
  login: (email: string, password: string) => apiPost<SessionResponse>('/auth/login', { email, password }),
  register: (request: RegisterRequestLike) => apiPost<UserResponse>('/auth/register', request),
  logout: () => apiDelete<void>('/auth/logout'),
};
