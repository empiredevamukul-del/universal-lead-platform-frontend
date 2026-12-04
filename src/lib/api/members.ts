import { apiGet, apiPatch, apiPost } from './client';
import type { InvitationResponse, MemberResponse } from './types';

export const membersApi = {
  list: () => apiGet<MemberResponse[]>('/members'),
  invite: (email: string, role: string) => apiPost<InvitationResponse>('/members', { email, role }),
  update: (membershipId: string, action: string) =>
    apiPatch<MemberResponse>(`/members/${membershipId}`, { action }),
  acceptInvitation: (token: string) => apiPost<MemberResponse>('/invitations/accept', { token }),
};
