import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from './client';
import type {
  PagedResponse,
  UpsertWhatsAppAutomation,
  UpsertWhatsAppTemplate,
  WhatsAppAutomationResponse,
  WhatsAppAutomationRunResponse,
  WhatsAppConversationResponse,
  WhatsAppMessageResponse,
  WhatsAppQuickReplyResponse,
  WhatsAppSettingsResponse,
  WhatsAppTemplateResponse,
} from './types';

export const whatsAppApi = {
  getSettings: () => apiGet<WhatsAppSettingsResponse>('/whatsapp/settings'),
  saveSettings: (input: {
    phoneNumberId?: string | null; wabaId?: string | null; accessToken?: string | null; webhookVerifyToken?: string | null;
  }) => apiPut<WhatsAppSettingsResponse>('/whatsapp/settings', input),
  testConnection: () =>
    apiPost<{ sandbox: boolean; ok: boolean; message: string }>('/whatsapp/settings/test'),
  listConversations: (params: { page: number; size: number; search?: string; filter?: string }) => {
    const query = new URLSearchParams();
    query.set('page', String(params.page));
    query.set('size', String(params.size));
    if (params.search) query.set('search', params.search);
    if (params.filter && params.filter !== 'ALL') query.set('filter', params.filter);
    return apiGet<PagedResponse<WhatsAppConversationResponse>>(`/whatsapp/conversations?${query.toString()}`);
  },
  unreadCount: () => apiGet<{ count: number }>('/whatsapp/unread-count'),
  listMessages: (contactId: string) =>
    apiGet<WhatsAppMessageResponse[]>(`/whatsapp/conversations/${contactId}/messages`),
  sendMessage: (contactId: string, input: { body?: string; mediaType?: string; mediaUrl?: string; mediaName?: string }) =>
    apiPost<WhatsAppMessageResponse>(`/whatsapp/conversations/${contactId}/messages`, input),
  sendTemplate: (contactId: string, templateId: string, parameters: string[]) =>
    apiPost<WhatsAppMessageResponse>(`/whatsapp/conversations/${contactId}/template`, { templateId, parameters }),
  assignConversation: (contactId: string, assignedUserId: string | null) =>
    apiPatch<WhatsAppConversationResponse>(`/whatsapp/conversations/${contactId}/assign`, { assignedUserId }),
  updateTags: (contactId: string, tags: string[]) =>
    apiPatch<WhatsAppConversationResponse>(`/whatsapp/conversations/${contactId}/tags`, { tags }),
  createLeadFromChat: (contactId: string) =>
    apiPost<{ contactId: string; leadId: string }>(`/whatsapp/conversations/${contactId}/create-lead`),
  simulate: (input: { phone: string; text: string; name?: string | null }) =>
    apiPost<{ contactId: string; leadId: string | null; messageId: string }>('/whatsapp/simulate', input),
  listQuickReplies: () => apiGet<WhatsAppQuickReplyResponse[]>('/whatsapp/quick-replies'),
  createQuickReply: (input: { title: string; text: string }) =>
    apiPost<WhatsAppQuickReplyResponse>('/whatsapp/quick-replies', input),
  deleteQuickReply: (id: string) => apiDelete<void>(`/whatsapp/quick-replies/${id}`),
};

export const whatsAppTemplatesApi = {
  list: () => apiGet<WhatsAppTemplateResponse[]>('/whatsapp/templates'),
  create: (input: UpsertWhatsAppTemplate) => apiPost<WhatsAppTemplateResponse>('/whatsapp/templates', input),
  update: (id: string, input: UpsertWhatsAppTemplate) =>
    apiPatch<WhatsAppTemplateResponse>(`/whatsapp/templates/${id}`, input),
  remove: (id: string) => apiDelete<void>(`/whatsapp/templates/${id}`),
  sync: (id: string) => apiPost<WhatsAppTemplateResponse>(`/whatsapp/templates/${id}/sync`),
};

export const whatsAppAutomationsApi = {
  list: () => apiGet<WhatsAppAutomationResponse[]>('/whatsapp/automations'),
  create: (input: UpsertWhatsAppAutomation) =>
    apiPost<WhatsAppAutomationResponse>('/whatsapp/automations', input),
  update: (id: string, input: UpsertWhatsAppAutomation) =>
    apiPatch<WhatsAppAutomationResponse>(`/whatsapp/automations/${id}`, input),
  setActive: (id: string, active: boolean) =>
    apiPatch<WhatsAppAutomationResponse>(`/whatsapp/automations/${id}/active`, { active }),
  duplicate: (id: string) => apiPost<WhatsAppAutomationResponse>(`/whatsapp/automations/${id}/duplicate`),
  remove: (id: string) => apiDelete<void>(`/whatsapp/automations/${id}`),
  runs: (page = 0, size = 20) =>
    apiGet<PagedResponse<WhatsAppAutomationRunResponse>>(`/whatsapp/automations/runs?page=${page}&size=${size}`),
};
