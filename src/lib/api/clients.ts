import { apiGet, apiPost } from './client';
import type { ClientResponse, PagedResponse } from './types';

export interface ClientListParams {
  page: number;
  size: number;
  search?: string;
  assigneeIds?: string[];
}

export const clientsApi = {
  list: (params: ClientListParams) => {
    const query = new URLSearchParams();
    query.set('page', String(params.page));
    query.set('size', String(params.size));
    if (params.search) query.set('search', params.search);
    if (params.assigneeIds?.length) query.set('assigneeIds', params.assigneeIds.join(','));
    return apiGet<PagedResponse<ClientResponse>>(`/clients?${query.toString()}`);
  },
  get: (id: string) => apiGet<ClientResponse>(`/clients/${id}`),
  create: (input: {
    name: string; email?: string | null; phone?: string | null; company?: string | null;
    service?: string | null; assignedUserId?: string | null;
  }) => apiPost<ClientResponse>('/clients', input),
  convertLead: (leadId: string) => apiPost<ClientResponse>(`/clients/from-lead/${leadId}`),
};
