import { apiDelete, apiGet, apiPatch, apiPost } from './client';
import type {
  CreateLeadRequest,
  LeadActivityResponse,
  LeadDetailResponse,
  LeadListParams,
  LeadResponse,
  PagedResponse,
  UpdateLeadRequest,
} from './types';

const LEAD_PAGE_SIZE = 20;

function listQuery(params: LeadListParams): string {
  const query = new URLSearchParams({
    page: String(params.page),
    size: String(params.size || LEAD_PAGE_SIZE),
  });
  if (params.search.trim()) {
    query.set('search', params.search.trim());
  }
  if (params.stageId) {
    query.set('stageId', params.stageId);
  }
  if (params.unassigned) {
    query.set('unassigned', 'true');
  } else if (params.ownerId) {
    query.set('ownerId', params.ownerId);
  }
  return query.toString();
}

export const leadsApi = {
  list: (params: LeadListParams) =>
    apiGet<PagedResponse<LeadResponse>>(`/leads?${listQuery(params)}`),
  get: (leadId: string) => apiGet<LeadDetailResponse>(`/leads/${leadId}`),
  activities: (leadId: string) =>
    apiGet<LeadActivityResponse[]>(`/leads/${leadId}/activities`),
  create: (body: CreateLeadRequest) => apiPost<LeadResponse>('/leads', body),
  update: (leadId: string, body: UpdateLeadRequest) =>
    apiPatch<LeadResponse>(`/leads/${leadId}`, body),
  changeStage: (leadId: string, stageId: string) =>
    apiPatch<LeadResponse>(`/leads/${leadId}/stage`, { stageId }),
  assign: (leadId: string, ownerId: string | null) =>
    apiPatch<LeadResponse>(`/leads/${leadId}/assign`, { ownerId }),
  remove: (leadId: string) => apiDelete<void>(`/leads/${leadId}`),
};
