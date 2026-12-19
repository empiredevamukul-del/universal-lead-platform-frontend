import { apiDelete, apiGet, apiPatch, apiPost } from './client';
import type { UpsertVisitingCard, VisitingCardResponse } from './types';

export const visitingCardsApi = {
  list: () => apiGet<VisitingCardResponse[]>('/visiting-cards'),
  create: (input: UpsertVisitingCard) => apiPost<VisitingCardResponse>('/visiting-cards', input),
  update: (id: string, input: UpsertVisitingCard) => apiPatch<VisitingCardResponse>(`/visiting-cards/${id}`, input),
  setActive: (id: string, active: boolean) =>
    apiPatch<VisitingCardResponse>(`/visiting-cards/${id}/active`, { active }),
  remove: (id: string) => apiDelete<void>(`/visiting-cards/${id}`),
  getPublic: (slug: string) => apiGet<VisitingCardResponse>(`/public-cards/${slug}`),
};
