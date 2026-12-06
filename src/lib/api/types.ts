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
}

export interface UpdateStageRequest {
  name: string;
  position: number;
  closed: boolean;
  color?: string;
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
}

export interface LeadActivityResponse {
  id: string;
  leadId: string;
  actorUserId: string | null;
  action: string;
  beforeData: Record<string, unknown>;
  afterData: Record<string, unknown>;
  createdAt: string;
}

export interface LeadDetailResponse {
  lead: LeadResponse;
  pipelineName: string;
  stageName: string;
  activities: LeadActivityResponse[];
}

export interface LeadListParams {
  page: number;
  size: number;
  search: string;
  stageId: string;
  ownerId: string;
  unassigned: boolean;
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
}

export interface UpdateLeadRequest {
  name?: string;
  phone?: string | null;
  email?: string | null;
  budgetMin?: string | null;
  budgetMax?: string | null;
  currency?: string;
  preferredLocation?: string | null;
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
}
