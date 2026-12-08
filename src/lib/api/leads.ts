import {
  apiDelete,
  apiGet,
  apiGetBlob,
  apiPatch,
  apiPost,
  apiPostForDownload,
  apiUpload,
  type DownloadResult,
} from './client';
import type {
  BulkActionResponse,
  CreateLeadRequest,
  ExportJobResponse,
  ExportLeadsRequest,
  ImportCommitResponse,
  ImportReviewResponse,
  LeadActivityResponse,
  LeadCountsResponse,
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
  if (params.stageIds.length > 0) {
    query.set('stageIds', params.stageIds.join(','));
  }
  if (params.sourceIds.length > 0) {
    query.set('sourceIds', params.sourceIds.join(','));
  }
  if (params.campaignIds.length > 0) {
    query.set('campaignIds', params.campaignIds.join(','));
  }
  if (params.assigneeIds.length > 0) {
    query.set('assigneeIds', params.assigneeIds.join(','));
  }
  if (params.includeUnassigned) {
    query.set('includeUnassigned', 'true');
  }
  if (params.tab && params.tab !== 'all') {
    query.set('tab', params.tab);
  }
  if (params.dateFrom) {
    query.set('dateFrom', params.dateFrom);
  }
  if (params.dateTo) {
    query.set('dateTo', params.dateTo);
  }
  if (params.importBatchId) {
    query.set('importBatchId', params.importBatchId);
  }
  if (params.sort && params.sort !== 'createdDesc') {
    query.set('sort', params.sort);
  }
  return query.toString();
}

function countsQuery(params: LeadListParams): string {
  const query = new URLSearchParams();
  if (params.search.trim()) {
    query.set('search', params.search.trim());
  }
  if (params.stageIds.length > 0) {
    query.set('stageIds', params.stageIds.join(','));
  }
  if (params.sourceIds.length > 0) {
    query.set('sourceIds', params.sourceIds.join(','));
  }
  if (params.campaignIds.length > 0) {
    query.set('campaignIds', params.campaignIds.join(','));
  }
  if (params.assigneeIds.length > 0) {
    query.set('assigneeIds', params.assigneeIds.join(','));
  }
  if (params.includeUnassigned) {
    query.set('includeUnassigned', 'true');
  }
  if (params.dateFrom) {
    query.set('dateFrom', params.dateFrom);
  }
  if (params.dateTo) {
    query.set('dateTo', params.dateTo);
  }
  const suffix = query.toString();
  return suffix ? `?${suffix}` : '';
}

export const leadsApi = {
  list: (params: LeadListParams) =>
    apiGet<PagedResponse<LeadResponse>>(`/leads?${listQuery(params)}`),
  counts: (params: LeadListParams) =>
    apiGet<LeadCountsResponse>(`/leads/counts${countsQuery(params)}`),
  get: (leadId: string) => apiGet<LeadDetailResponse>(`/leads/${leadId}`),
  activities: (leadId: string) =>
    apiGet<LeadActivityResponse[]>(`/leads/${leadId}/activities`),
  create: (body: CreateLeadRequest) => apiPost<LeadResponse>('/leads', body),
  update: (leadId: string, body: UpdateLeadRequest) =>
    apiPatch<LeadResponse>(`/leads/${leadId}`, body),
  changeStage: (leadId: string, stageId: string, lostReason?: string) =>
    apiPatch<LeadResponse>(`/leads/${leadId}/stage`, lostReason ? { stageId, lostReason } : { stageId }),
  assign: (leadId: string, ownerId: string | null) =>
    apiPatch<LeadResponse>(`/leads/${leadId}/assign`, { ownerId }),
  scheduleFollowup: (leadId: string, followUpAt: string, note?: string) =>
    apiPost<LeadResponse>(`/leads/${leadId}/followups`, { followUpAt, note: note || undefined }),
  addNote: (leadId: string, text: string) =>
    apiPost<LeadResponse>(`/leads/${leadId}/notes`, { text }),
  logCall: (leadId: string) => apiPost<LeadResponse>(`/leads/${leadId}/call`),
  bulkAssign: (body: { leadIds: string[]; ownerId?: string | null; roundRobinUserIds?: string[] }) =>
    apiPost<BulkActionResponse>('/leads/bulk/assign', body),
  bulkStatus: (body: { leadIds: string[]; stageId: string; lostReason?: string }) =>
    apiPost<BulkActionResponse>('/leads/bulk/status', body),
  bulkFollowup: (body: { leadIds: string[]; followUpAt: string; note?: string }) =>
    apiPost<BulkActionResponse>('/leads/bulk/followup', body),
  bulkDelete: (leadIds: string[]) =>
    apiPost<BulkActionResponse>('/leads/bulk/delete', { leadIds }),
  remove: (leadId: string) => apiDelete<void>(`/leads/${leadId}`),

  exportLeads: (body: ExportLeadsRequest): Promise<DownloadResult> =>
    apiPostForDownload('/leads/export', body),
  exportJob: (jobId: string) => apiGet<ExportJobResponse>(`/leads/export/jobs/${jobId}`),
  exportJobDownload: (jobId: string) => apiGetBlob(`/leads/export/jobs/${jobId}/download`),

  importTemplate: () => apiGetBlob('/leads/import/template'),
  importUpload: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiUpload<ImportReviewResponse>('/leads/import/upload', formData);
  },
  importAssign: (batchId: string, mode: string, employeeIds: string[]) =>
    apiPost<ImportReviewResponse>(`/leads/import/${batchId}/assign`, { mode, employeeIds }),
  importCommit: (batchId: string, duplicateDecisions: Record<string, string>) =>
    apiPost<ImportCommitResponse>(`/leads/import/${batchId}/commit`, { duplicateDecisions }),
};
