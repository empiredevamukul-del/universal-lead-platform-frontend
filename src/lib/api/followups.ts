import { apiGet, apiPatch, apiPost } from './client';
import type { FollowUpCountsResponse, FollowUpResponse, PagedResponse } from './types';

export interface FollowUpListParams {
  page: number;
  size: number;
  search?: string;
  status?: string;
  type?: string;
  assigneeIds?: string[];
  dateFrom?: string;
  dateTo?: string;
}

function listQuery(params: FollowUpListParams): string {
  const query = new URLSearchParams();
  query.set('page', String(params.page));
  query.set('size', String(params.size));
  if (params.search) query.set('search', params.search);
  if (params.status && params.status !== 'ALL') query.set('status', params.status);
  if (params.type && params.type !== 'ALL') query.set('type', params.type);
  if (params.assigneeIds?.length) query.set('assigneeIds', params.assigneeIds.join(','));
  if (params.dateFrom) query.set('dateFrom', params.dateFrom);
  if (params.dateTo) query.set('dateTo', params.dateTo);
  return query.toString();
}

export const followUpsApi = {
  list: (params: FollowUpListParams) => apiGet<PagedResponse<FollowUpResponse>>(`/follow-ups?${listQuery(params)}`),
  counts: (params: Omit<FollowUpListParams, 'page' | 'size' | 'status'>) => {
    const query = new URLSearchParams();
    if (params.search) query.set('search', params.search);
    if (params.type && params.type !== 'ALL') query.set('type', params.type);
    if (params.assigneeIds?.length) query.set('assigneeIds', params.assigneeIds.join(','));
    if (params.dateFrom) query.set('dateFrom', params.dateFrom);
    if (params.dateTo) query.set('dateTo', params.dateTo);
    const suffix = query.toString();
    return apiGet<FollowUpCountsResponse>(suffix ? `/follow-ups/counts?${suffix}` : '/follow-ups/counts');
  },
  create: (input: {
    leadId: string; scheduledAt: string; subject?: string; type?: string; assignedUserId?: string | null; note?: string;
  }) => apiPost<FollowUpResponse>('/follow-ups', input),
  complete: (id: string) => apiPost<FollowUpResponse>(`/follow-ups/${id}/complete`),
  reschedule: (id: string, scheduledAt: string) => apiPatch<FollowUpResponse>(`/follow-ups/${id}/reschedule`, { scheduledAt }),
  assign: (id: string, assignedUserId: string | null) =>
    apiPatch<FollowUpResponse>(`/follow-ups/${id}/assign`, { assignedUserId }),
  update: (id: string, input: { subject: string; type: string; scheduledAt: string; note?: string | null }) =>
    apiPatch<FollowUpResponse>(`/follow-ups/${id}`, input),
};
