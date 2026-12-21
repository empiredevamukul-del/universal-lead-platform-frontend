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
  referredByPartnerId?: string | null;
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
  referredByPartnerId?: string | null;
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
  referredByPartnerId?: string | null;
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

export type FollowUpStatusFilter = 'ALL' | 'PENDING' | 'DONE' | 'MISSED';

export interface FollowUpResponse {
  id: string;
  leadId: string;
  leadName: string | null;
  leadEmail: string | null;
  leadPhone: string | null;
  subject: string;
  type: string;
  assignedUserId: string | null;
  assignedName: string | null;
  scheduledAt: string;
  status: 'PENDING' | 'DONE' | 'MISSED';
  note: string | null;
  overdue: boolean;
  completedAt: string | null;
  createdAt: string;
}

export interface FollowUpCountsResponse {
  total: number;
  pending: number;
  done: number;
  missed: number;
}

export interface ClientResponse {
  id: string;
  leadId: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  service: string | null;
  assignedUserId: string | null;
  assignedName: string | null;
  status: string;
  convertedAt: string;
  createdAt: string;
}

export type MarketingChannel = 'META' | 'LINKEDIN' | 'GOOGLE_ADS';

export interface MarketingEntryResponse {
  id: string;
  channel: MarketingChannel;
  entryDate: string;
  campaignName: string;
  dailyBudget: number;
  dailySpend: number;
  impressions: number;
  clicks: number;
  leads: number;
  remark: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertMarketingEntry {
  entryDate: string;
  campaignName: string;
  dailyBudget: number;
  dailySpend: number;
  impressions: number;
  clicks: number;
  leads: number;
  remark?: string | null;
}

export interface SocialPostResponse {
  id: string;
  entryDate: string;
  postType: 'POST' | 'REEL';
  title: string;
  link: string | null;
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  messagesReceived: number;
  remark: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertSocialPost {
  entryDate: string;
  postType: 'POST' | 'REEL';
  title: string;
  link?: string | null;
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  messagesReceived: number;
  remark?: string | null;
}

export interface KnowledgeEntryResponse {
  id: string;
  title: string;
  category: string;
  content: string;
  link: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertKnowledgeEntry {
  title: string;
  category?: string | null;
  content?: string | null;
  link?: string | null;
}

export type EmailContactStatus = 'SUBSCRIBED' | 'UNSUBSCRIBED' | 'BOUNCED';

export interface EmailContactResponse {
  id: string;
  name: string;
  email: string;
  listName: string;
  campaignName: string | null;
  status: EmailContactStatus;
  lastSentAt: string | null;
  opens: number;
  clicks: number;
  createdAt: string;
  updatedAt: string;
}

export interface EmailCountsResponse {
  subscribed: number;
  unsubscribed: number;
  bounced: number;
}

export interface UpsertEmailContact {
  name: string;
  email: string;
  listName?: string | null;
  campaignName?: string | null;
  status?: string | null;
  lastSentAt?: string | null;
  opens: number;
  clicks: number;
}

export interface AttendanceResponse {
  id: string | null;
  userId: string;
  employeeName: string;
  month: string;
  workingDays: number;
  availableDays: number;
  leaves: number;
  permissionDays: number;
  lateMark: number;
  halfday: number;
  deductDays: number;
  netPay: number;
  leaveCarryForward: number;
}

export interface UpsertAttendance {
  workingDays: number;
  leaves: number;
  permissionDays: number;
  lateMark: number;
  halfday: number;
  deductDays: number;
  netPay: number;
  leaveCarryForward: number;
}

export interface CaPartnerResponse {
  id: string;
  name: string;
  firmName: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  specialization: string | null;
  icaiNumber: string | null;
  status: 'ACTIVE' | 'PROSPECT' | 'INACTIVE';
  notes: string | null;
  leadsReferred: number;
  clientsConverted: number;
  commissionEarned: number;
  commissionPending: number;
  commissionPaid: number;
  createdAt: string;
  updatedAt: string;
}

export interface CaPartnerCountsResponse {
  all: number;
  active: number;
  prospect: number;
  inactive: number;
}

export interface UpsertCaPartner {
  name: string;
  firmName?: string | null;
  email?: string | null;
  phone?: string | null;
  city?: string | null;
  specialization?: string | null;
  icaiNumber?: string | null;
  status?: string | null;
  notes?: string | null;
}

export interface CaCommissionResponse {
  id: string;
  partnerId: string;
  leadId: string | null;
  clientName: string;
  entryDate: string;
  amount: number;
  status: 'PENDING' | 'PAID';
  remark: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertCaCommission {
  leadId?: string | null;
  clientName: string;
  entryDate: string;
  amount: number;
  status?: string | null;
  remark?: string | null;
}

export interface ReferredLeadResponse {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  stageName: string | null;
  stageType: string | null;
  ownerName: string | null;
  createdAt: string;
}

export type VisitingCardTheme = 'classic' | 'modern' | 'minimal';

export interface VisitingCardResponse {
  id: string;
  userId: string | null;
  slug: string;
  name: string;
  designation: string | null;
  company: string;
  phone: string | null;
  whatsappNumber: string | null;
  email: string | null;
  website: string | null;
  officeAddress: string | null;
  linkedinUrl: string | null;
  photoData: string | null;
  theme: VisitingCardTheme;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertVisitingCard {
  userId?: string | null;
  name: string;
  designation?: string | null;
  company: string;
  phone?: string | null;
  whatsappNumber?: string | null;
  email?: string | null;
  website?: string | null;
  officeAddress?: string | null;
  linkedinUrl?: string | null;
  photoData?: string | null;
  theme?: string | null;
  active?: boolean | null;
}

export interface WhatsAppSettingsResponse {
  phoneNumberId: string | null;
  wabaId: string | null;
  tokenSet: boolean;
  tokenLast4: string | null;
  verifyTokenSet: boolean;
  sandbox: boolean;
  webhookPath: string;
}

export interface WhatsAppConversationResponse {
  contactId: string;
  phone: string;
  displayName: string | null;
  leadId: string | null;
  leadName: string | null;
  leadStageName: string | null;
  leadStageType: string | null;
  leadSourceName: string | null;
  assignedUserId: string | null;
  assignedName: string | null;
  doNotContact: boolean;
  tags: string[];
  lastMessagePreview: string;
  lastMessageAt: string | null;
  lastCustomerMessageAt: string | null;
  unreadCount: number;
  within24h: boolean;
}

export interface WhatsAppMessageResponse {
  id: string;
  contactId: string;
  direction: 'IN' | 'OUT';
  body: string;
  mediaType: string;
  mediaUrl: string | null;
  mediaName: string | null;
  status: string;
  sendError: string | null;
  createdAt: string;
}

export interface WhatsAppTemplateResponse {
  id: string;
  name: string;
  category: string;
  language: string;
  body: string;
  status: 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  updatedAt: string;
}

export interface UpsertWhatsAppTemplate {
  name: string;
  category?: string | null;
  language?: string | null;
  body: string;
  status?: string | null;
}

export type WhatsAppTriggerType =
  | 'NEW_LEAD_CREATED' | 'MESSAGE_RECEIVED' | 'KEYWORD_MATCH' | 'LEAD_STATUS_CHANGED'
  | 'FOLLOWUP_CREATED' | 'FOLLOWUP_MISSED' | 'NO_REPLY';

export interface WhatsAppAutomationResponse {
  id: string;
  name: string;
  triggerType: WhatsAppTriggerType;
  triggerConfig: Record<string, unknown>;
  conditions: Record<string, unknown>;
  actions: Array<Record<string, unknown>>;
  active: boolean;
  runsCount: number;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertWhatsAppAutomation {
  name: string;
  triggerType: string;
  triggerConfig?: Record<string, unknown>;
  conditions?: Record<string, unknown>;
  actions?: Array<Record<string, unknown>>;
  active?: boolean | null;
}

export interface WhatsAppAutomationRunResponse {
  id: string;
  automationId: string;
  automationName: string;
  leadId: string | null;
  contactId: string | null;
  triggerEvent: string;
  status: 'SUCCESS' | 'FAILED';
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface WhatsAppQuickReplyResponse {
  id: string;
  title: string;
  text: string;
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
