import { apiDelete, apiGet, apiPatch, apiPost } from './client';
import type {
  KnowledgeEntryResponse,
  MarketingChannel,
  MarketingEntryResponse,
  PagedResponse,
  SocialPostResponse,
  UpsertKnowledgeEntry,
  UpsertMarketingEntry,
  UpsertSocialPost,
} from './types';

function entryQuery(params: {
  channel: MarketingChannel; campaign?: string; dateFrom?: string; dateTo?: string; page: number; size: number;
}): string {
  const query = new URLSearchParams();
  query.set('channel', params.channel);
  query.set('page', String(params.page));
  query.set('size', String(params.size));
  if (params.campaign) query.set('campaign', params.campaign);
  if (params.dateFrom) query.set('dateFrom', params.dateFrom);
  if (params.dateTo) query.set('dateTo', params.dateTo);
  return query.toString();
}

export const performanceApi = {
  list: (params: {
    channel: MarketingChannel; campaign?: string; dateFrom?: string; dateTo?: string; page: number; size: number;
  }) => apiGet<PagedResponse<MarketingEntryResponse>>(`/performance-marketing/entries?${entryQuery(params)}`),
  campaigns: (channel: MarketingChannel) =>
    apiGet<string[]>(`/performance-marketing/campaigns?channel=${channel}`),
  create: (channel: MarketingChannel, input: UpsertMarketingEntry) =>
    apiPost<MarketingEntryResponse>(`/performance-marketing/entries?channel=${channel}`, input),
  update: (id: string, input: UpsertMarketingEntry) =>
    apiPatch<MarketingEntryResponse>(`/performance-marketing/entries/${id}`, input),
  remove: (id: string) => apiDelete<void>(`/performance-marketing/entries/${id}`),
};

export interface SocialPostListParams {
  postType?: string;
  dateFrom?: string;
  dateTo?: string;
  page: number;
  size: number;
}

export const socialPostsApi = {
  list: (params: SocialPostListParams) => {
    const query = new URLSearchParams();
    query.set('page', String(params.page));
    query.set('size', String(params.size));
    if (params.postType && params.postType !== 'ALL') query.set('postType', params.postType);
    if (params.dateFrom) query.set('dateFrom', params.dateFrom);
    if (params.dateTo) query.set('dateTo', params.dateTo);
    return apiGet<PagedResponse<SocialPostResponse>>(`/social-posts?${query.toString()}`);
  },
  create: (input: UpsertSocialPost) => apiPost<SocialPostResponse>('/social-posts', input),
  update: (id: string, input: UpsertSocialPost) => apiPatch<SocialPostResponse>(`/social-posts/${id}`, input),
  remove: (id: string) => apiDelete<void>(`/social-posts/${id}`),
};

export const knowledgeApi = {
  list: (search: string, page = 0, size = 100) => {
    const query = new URLSearchParams();
    query.set('page', String(page));
    query.set('size', String(size));
    if (search) query.set('search', search);
    return apiGet<PagedResponse<KnowledgeEntryResponse>>(`/knowledge-entries?${query.toString()}`);
  },
  create: (input: UpsertKnowledgeEntry) => apiPost<KnowledgeEntryResponse>('/knowledge-entries', input),
  update: (id: string, input: UpsertKnowledgeEntry) =>
    apiPatch<KnowledgeEntryResponse>(`/knowledge-entries/${id}`, input),
  remove: (id: string) => apiDelete<void>(`/knowledge-entries/${id}`),
};
