import { apiGet, apiPost } from './client';
import type { SessionResponse, WorkspaceSummary } from './types';

export interface CreateWorkspacePayload {
  name: string;
  slug: string;
  timezone: string;
  locale: string;
}

export const workspacesApi = {
  list: () => apiGet<WorkspaceSummary[]>('/workspaces'),
  create: (payload: CreateWorkspacePayload) => apiPost<WorkspaceSummary>('/workspaces', payload),
  switch: (tenantId: string) => apiPost<SessionResponse>(`/workspaces/${tenantId}/switch`),
};
