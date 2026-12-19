import { apiGet, apiPut } from './client';
import type { AttendanceResponse, UpsertAttendance } from './types';

export const attendanceApi = {
  list: (month: string) => apiGet<AttendanceResponse[]>(`/attendance?month=${month}`),
  upsert: (userId: string, month: string, input: UpsertAttendance) =>
    apiPut<AttendanceResponse>(`/attendance/${userId}?month=${month}`, input),
};
