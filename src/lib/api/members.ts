import { apiGet, apiPatch, apiPost } from './client';
import type { InvitationResponse, MemberResponse } from './types';

export const membersApi = {
  list: () => apiGet<MemberResponse[]>('/members'),
  invite: (email: string, role: string) => apiPost<InvitationResponse>('/members', { email, role }),
  update: (membershipId: string, action: string | null, onLeave?: boolean, checkedIn?: boolean) =>
    apiPatch<MemberResponse>(`/members/${membershipId}`, { action, onLeave, checkedIn }),
  updateOwnAvailability: (onLeave: boolean | undefined, checkedIn: boolean | undefined) =>
    apiPatch<MemberResponse>('/members/me/availability', { onLeave, checkedIn }),
  acceptInvitation: (token: string) => apiPost<MemberResponse>('/invitations/accept', { token }),
};
