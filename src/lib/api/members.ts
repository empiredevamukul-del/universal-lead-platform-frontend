import { apiGet, apiPatch, apiPost } from './client';
import type { InvitationPreviewResponse, InvitationResponse, MemberResponse } from './types';

export const membersApi = {
  list: () => apiGet<MemberResponse[]>('/members'),
  invite: (email: string, role: string) => apiPost<InvitationResponse>('/members', { email, role }),
  update: (membershipId: string, action: string) =>
    apiPatch<MemberResponse>(`/members/${membershipId}`, { action }),
  previewInvitation: (token: string) =>
    apiGet<InvitationPreviewResponse>(`/invitations/${encodeURIComponent(token)}`),
  acceptInvitation: (token: string) =>
    apiPost<MemberResponse>(`/invitations/${encodeURIComponent(token)}/accept`),
};
