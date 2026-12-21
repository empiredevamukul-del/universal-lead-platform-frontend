import { apiDelete, apiGet, apiPatch, apiPost } from './client';
import type {
  EmailContactResponse,
  EmailCountsResponse,
  PagedResponse,
  UpsertEmailContact,
} from './types';

export interface EmailContactListParams {
  page: number;
  size: number;
  search?: string;
  statuses?: string[];
  lists?: string[];
  campaigns?: string[];
  dateFrom?: string;
  dateTo?: string;
}

export const emailContactsApi = {
  list: (params: EmailContactListParams) => {
    const query = new URLSearchParams();
    query.set('page', String(params.page));
    query.set('size', String(params.size));
    if (params.search) query.set('search', params.search);
    if (params.statuses?.length) query.set('statuses', params.statuses.join(','));
    if (params.lists?.length) query.set('lists', params.lists.join(','));
    if (params.campaigns?.length) query.set('campaigns', params.campaigns.join(','));
    if (params.dateFrom) query.set('dateFrom', params.dateFrom);
    if (params.dateTo) query.set('dateTo', params.dateTo);
    return apiGet<PagedResponse<EmailContactResponse>>(`/email-contacts?${query.toString()}`);
  },
  counts: () => apiGet<EmailCountsResponse>('/email-contacts/counts'),
  lists: () => apiGet<string[]>('/email-contacts/lists'),
  campaigns: () => apiGet<string[]>('/email-contacts/campaigns'),
  create: (input: UpsertEmailContact) => apiPost<EmailContactResponse>('/email-contacts', input),
  update: (id: string, input: UpsertEmailContact) => apiPatch<EmailContactResponse>(`/email-contacts/${id}`, input),
  changeStatus: (id: string, status: string) =>
    apiPatch<EmailContactResponse>(`/email-contacts/${id}/status`, { status }),
  remove: (id: string) => apiDelete<void>(`/email-contacts/${id}`),
  importRows: (rows: Array<{
    name?: string | null; email: string; listName?: string | null; campaignName?: string | null; status?: string | null;
  }>) => apiPost<{ created: number; skippedDuplicates: number; failed: number }>('/email-contacts/import', { rows }),
};
