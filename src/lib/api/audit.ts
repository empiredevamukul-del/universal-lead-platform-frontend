import { apiGet } from './client';
import type { AuditEventResponse, PagedResponse } from './types';

export const auditApi = {
  list: (page = 0, size = 25) =>
    apiGet<PagedResponse<AuditEventResponse>>(`/audit-events?page=${page}&size=${size}`),
};
