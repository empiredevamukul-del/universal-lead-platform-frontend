export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  role: string;
  timezone: string;
  locale: string;
}

export interface SessionResponse {
  userId: string;
  email: string;
  fullName: string;
  activeTenantId: string | null;
  workspaces: WorkspaceSummary[];
  csrfToken: string;
  expiresAt: string;
  workspaceRequired: boolean;
}

export interface UserResponse {
  id: string;
  email: string;
  fullName: string;
}

export interface CsrfResponse {
  token: string;
}

export interface InvitationResponse {
  id: string;
  tenantId: string;
  email: string;
  role: string;
  token: string;
  expiresAt: string;
}

export interface InvitationPreviewResponse {
  invitationId: string;
  tenantId: string;
  workspaceName: string;
  workspaceSlug: string;
  email: string;
  role: string;
  expiresAt: string;
}

export interface MemberResponse {
  membershipId: string | null;
  userId: string;
  email: string;
  fullName: string;
  role: string;
  status: string;
  onLeave?: boolean;
  checkedIn?: boolean;
}

export interface AuditEventResponse {
  id: string;
  tenantId: string | null;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: string;
}

export interface StageResponse {
  id: string;
  pipelineId: string;
  name: string;
  position: number;
  closed: boolean;
  color: string | null;
  stageType?: string;
}

export interface PipelineResponse {
  id: string;
  name: string;
  status: string;
  stages: StageResponse[];
}

export interface CreateStageRequest {
  name: string;
  position?: number;
  closed?: boolean;
  color?: string;
  stageType?: string;
}

export interface UpdateStageRequest {
  name: string;
  position: number;
  closed: boolean;
  color?: string;
  stageType?: string;
}

export interface LeadResponse {
  id: string;
  tenantId: string;
  pipelineId: string;
  stageId: string;
  ownerId: string | null;
  name: string;
  phone: string | null;
  email: string | null;
  budgetMin: string | null;
  budgetMax: string | null;
  currency: string;
  preferredLocation: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  company?: string | null;
  sourceId?: string | null;
  sourceName?: string | null;
  campaignId?: string | null;
  campaignName?: string | null;
  externalRef?: string | null;
  formAnswers?: Record<string, unknown>;
  priority?: string;
  assignedAt?: string | null;
  assignmentRuleId?: string | null;
  nextFollowupAt?: string | null;
  followUpNote?: string | null;
  lastActivityAt?: string | null;
  convertedAt?: string | null;
  lostReason?: string | null;
  importBatchId?: string | null;
  site?: string | null;
  stageName?: string | null;
  stageType?: string | null;
  ownerName?: string | null;
}

export interface LeadActivityResponse {
  id: string;
  leadId: string;
  actorUserId: string | null;
  action: string;
  beforeData: Record<string, unknown>;
  afterData: Record<string, unknown>;
  createdAt: string;
  message?: string | null;
}

export interface LeadDetailResponse {
  lead: LeadResponse;
  pipelineName: string;
  stageName: string;
  activities: LeadActivityResponse[];
  sourceName?: string | null;
  campaignName?: string | null;
}

export type LeadTab = 'all' | 'unassigned' | 'untouched' | 'converted' | 'lost';

export interface LeadListParams {
  page: number;
  size: number;
  search: string;
  stageIds: string[];
  sourceIds: string[];
  campaignIds: string[];
  assigneeIds: string[];
  includeUnassigned: boolean;
  tab: LeadTab;
  dateFrom?: string;
  dateTo?: string;
  importBatchId?: string;
  sort?: string;
}

export interface LeadCountsResponse {
  unassigned: number;
  untouched: number;
}

export interface CreateLeadRequest {
  name: string;
  phone?: string;
  email?: string;
  pipelineId: string;
  stageId: string;
  ownerId?: string;
  budgetMin?: string;
  budgetMax?: string;
  currency?: string;
  preferredLocation?: string;
  company?: string;
  sourceId?: string;
  campaignId?: string;
  priority?: string;
  nextFollowupAt?: string;
  site?: string;
  roundRobin?: boolean;
  forceCreate?: boolean;
  formAnswers?: Record<string, unknown>;
}

export interface UpdateLeadRequest {
  name?: string;
  phone?: string | null;
  email?: string | null;
  budgetMin?: string | null;
  budgetMax?: string | null;
  currency?: string | null;
  preferredLocation?: string | null;
  company?: string | null;
  sourceId?: string | null;
  campaignId?: string | null;
  priority?: string;
  nextFollowupAt?: string | null;
  site?: string | null;
}

export interface BulkActionResponse {
  requested: number;
  succeeded: number;
  skipped: number;
  failed: number;
}

export interface ExportLeadsRequest {
  search?: string;
  stageIds?: string[];
  sourceIds?: string[];
  campaignIds?: string[];
  assigneeIds?: string[];
  includeUnassigned?: boolean;
  tab?: string;
  dateFrom?: string;
  dateTo?: string;
  leadIds?: string[];
}

export interface ExportJobResponse {
  id: string;
  status: string;
  rowCount: number;
  createdAt: string;
  error?: string | null;
}

export interface ImportReviewRow {
  rowNumber: number;
  name: string | null;
  phone: string | null;
  email: string | null;
  source: string | null;
  campaign: string | null;
  errors: string[];
  duplicateLeadId: string | null;
  duplicateLeadName: string | null;
  duplicateKind: string | null;
}

export interface ImportReviewResponse {
  batchId: string;
  fileName: string;
  totalRows: number;
  validRows: number;
  errorRows: number;
  duplicateRows: number;
  rows: ImportReviewRow[];
}

export interface ImportCommitResponse {
  batchId: string;
  imported: number;
  updated: number;
  skipped: number;
  failed: number;
}

export interface SourceResponse {
  id: string;
  name: string;
  icon: string | null;
  active: boolean;
  system: boolean;
}

export interface CampaignResponse {
  id: string;
  sourceId: string;
  sourceName: string | null;
  name: string;
  externalId: string | null;
  active: boolean;
}

export interface CreateCampaignRequest {
  sourceId: string;
  name: string;
  externalId?: string;
}

export interface AssignmentRuleMember {
  userId: string;
  userName: string | null;
  position: number;
  weight: number;
  active: boolean;
}

export interface AssignmentRuleResponse {
  id: string;
  name: string;
  priority: number;
  defaultRule: boolean;
  active: boolean;
  sourceId: string | null;
  sourceName: string | null;
  campaignId: string | null;
  campaignName: string | null;
  requireCheckedIn: boolean;
  withinWorkingHours: boolean;
  maxUntouched: number | null;
  skipOnLeave: boolean;
  fallbackMode: string;
  fallbackUserId: string | null;
  fallbackUserName: string | null;
  lastUserId: string | null;
  members: AssignmentRuleMember[];
}

export interface AssignmentRuleMemberInput {
  userId: string;
  weight: number;
}

export interface AssignmentRuleRequest {
  name: string;
  priority?: number;
  defaultRule?: boolean;
  active?: boolean;
  sourceId?: string | null;
  campaignId?: string | null;
  requireCheckedIn?: boolean;
  withinWorkingHours?: boolean;
  maxUntouched?: number | null;
  skipOnLeave?: boolean;
  fallbackMode?: string;
  fallbackUserId?: string | null;
  members?: AssignmentRuleMemberInput[];
}

export interface TestAssignmentResponse {
  ruleId: string | null;
  ruleName: string | null;
  assigneeUserId: string | null;
  assigneeName: string | null;
  reason: string;
}

export interface IntegrationResponse {
  provider: string;
  sourceName: string;
  sourceId: string | null;
  webhookUrl: string;
  connected: boolean;
  lastReceivedAt: string | null;
  lastStatus: string | null;
}

export interface RotateSecretResponse {
  provider: string;
  secret: string;
  webhookUrl: string;
}

export interface PagedResponse<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface FieldError {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  fieldErrors: FieldError[];
  correlationId: string;
  existingLeadId?: string | null;
  existingLeadName?: string | null;
  existingOwnerId?: string | null;
}
