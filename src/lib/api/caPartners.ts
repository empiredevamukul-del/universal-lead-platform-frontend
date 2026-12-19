import { apiDelete, apiGet, apiPatch, apiPost } from './client';
import type {
  CaCommissionResponse,
  CaPartnerCountsResponse,
  CaPartnerResponse,
  PagedResponse,
  ReferredLeadResponse,
  UpsertCaCommission,
  UpsertCaPartner,
} from './types';

export interface CaPartnerListParams {
  page: number;
  size: number;
  search?: string;
  city?: string;
  status?: string;
}

export const caPartnersApi = {
  list: (params: CaPartnerListParams) => {
    const query = new URLSearchParams();
    query.set('page', String(params.page));
    query.set('size', String(params.size));
    if (params.search) query.set('search', params.search);
    if (params.city) query.set('city', params.city);
    if (params.status && params.status !== 'ALL') query.set('status', params.status);
    return apiGet<PagedResponse<CaPartnerResponse>>(`/ca-partners?${query.toString()}`);
  },
  counts: () => apiGet<CaPartnerCountsResponse>('/ca-partners/counts'),
  cities: () => apiGet<string[]>('/ca-partners/cities'),
  get: (id: string) => apiGet<CaPartnerResponse>(`/ca-partners/${id}`),
  create: (input: UpsertCaPartner) => apiPost<CaPartnerResponse>('/ca-partners', input),
  update: (id: string, input: UpsertCaPartner) => apiPatch<CaPartnerResponse>(`/ca-partners/${id}`, input),
  referredLeads: (partnerId: string) => apiGet<ReferredLeadResponse[]>(`/ca-partners/${partnerId}/leads`),
  commissions: (partnerId: string) => apiGet<CaCommissionResponse[]>(`/ca-partners/${partnerId}/commissions`),
  createCommission: (partnerId: string, input: UpsertCaCommission) =>
    apiPost<CaCommissionResponse>(`/ca-partners/${partnerId}/commissions`, input),
  updateCommission: (commissionId: string, input: UpsertCaCommission) =>
    apiPatch<CaCommissionResponse>(`/ca-partners/commissions/${commissionId}`, input),
  deleteCommission: (commissionId: string) => apiDelete<void>(`/ca-partners/commissions/${commissionId}`),
};
