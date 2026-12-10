import type { LeadListParams } from './api/types';

export const queryKeys = {
  session: ['session'] as const,
  csrf: ['csrf'] as const,
  workspaces: ['workspaces'] as const,
  members: (tenantId: string) => ['members', tenantId] as const,
  invitation: (token: string) => ['invitation', token] as const,
  audit: (tenantId: string, page: number) => ['audit', tenantId, page] as const,
  pipelines: ['pipelines'] as const,
  leads: (tenantId: string) => ['leads', tenantId] as const,
  leadList: (tenantId: string, params: LeadListParams) => ['leads', tenantId, 'list', params] as const,
  leadCounts: (tenantId: string, params: LeadListParams) => ['leads', tenantId, 'counts', params] as const,
  leadDetail: (leadId: string) => ['leads', 'detail', leadId] as const,
  leadActivities: (leadId: string) => ['leads', 'activities', leadId] as const,
  sources: (tenantId: string) => ['sources', tenantId] as const,
  campaigns: (tenantId: string, sourceId?: string) => ['campaigns', tenantId, sourceId ?? 'all'] as const,
  assignmentRules: (tenantId: string) => ['assignment-rules', tenantId] as const,
  integrations: (tenantId: string) => ['integrations', tenantId] as const,
};
