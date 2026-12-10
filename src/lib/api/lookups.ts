import { apiGet, apiPatch, apiPost } from './client';
import type {
  AssignmentRuleRequest,
  AssignmentRuleResponse,
  CampaignResponse,
  CreateCampaignRequest,
  IntegrationResponse,
  RotateSecretResponse,
  SourceResponse,
  TestAssignmentResponse,
} from './types';

export const sourcesApi = {
  list: () => apiGet<SourceResponse[]>('/lead-sources'),
  create: (body: { name: string; icon?: string }) => apiPost<SourceResponse>('/lead-sources', body),
  update: (sourceId: string, body: { name?: string; icon?: string; active?: boolean }) =>
    apiPatch<SourceResponse>(`/lead-sources/${sourceId}`, body),
};

export const campaignsApi = {
  list: (sourceId?: string) =>
    apiGet<CampaignResponse[]>(sourceId ? `/campaigns?sourceId=${sourceId}` : '/campaigns'),
  create: (body: CreateCampaignRequest) => apiPost<CampaignResponse>('/campaigns', body),
};

export const assignmentRulesApi = {
  list: () => apiGet<AssignmentRuleResponse[]>('/assignment-rules'),
  create: (body: AssignmentRuleRequest) => apiPost<AssignmentRuleResponse>('/assignment-rules', body),
  update: (ruleId: string, body: AssignmentRuleRequest) =>
    apiPatch<AssignmentRuleResponse>(`/assignment-rules/${ruleId}`, body),
  reorder: (orderedRuleIds: string[]) =>
    apiPost<AssignmentRuleResponse[]>('/assignment-rules/reorder', { orderedRuleIds }),
  test: (sourceId: string | null, campaignId: string | null) =>
    apiPost<TestAssignmentResponse>('/assignment-rules/test', { sourceId, campaignId }),
};

export const integrationsApi = {
  list: () => apiGet<IntegrationResponse[]>('/integrations'),
  rotateSecret: (provider: string) =>
    apiPost<RotateSecretResponse>(`/integrations/${provider}/rotate-secret`),
};
