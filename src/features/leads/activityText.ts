import type { LeadActivityResponse } from '../../lib/api/types';

const ACTIVITY_LABELS: Record<string, string> = {
  LEAD_CREATED: 'Lead created',
  STAGE_CHANGED: 'Stage changed',
  LEAD_STAGE_CHANGED: 'Stage changed',
  STATUS_CHANGED: 'Stage changed',
  LEAD_ASSIGNED: 'Lead assigned',
  ASSIGNED: 'Lead assigned',
  OWNER_CHANGED: 'Lead assigned',
  LEAD_AUTO_ASSIGNED: 'Lead assigned',
  FOLLOWUP_SCHEDULED: 'Follow-up scheduled',
  FOLLOW_UP_SCHEDULED: 'Follow-up scheduled',
  FOLLOWUP_CREATED: 'Follow-up created',
  FOLLOWUP_COMPLETED: 'Follow-up completed',
  FOLLOWUP_RESCHEDULED: 'Follow-up rescheduled',
  CALL_LOGGED: 'Call logged',
  LEAD_UPDATED: 'Lead updated',
  LEAD_DELETED: 'Lead deleted',
  LEAD_NOTE: 'Note added',
};

export function humanActivity(activity: LeadActivityResponse): string {
  if (activity.message?.trim()) return activity.message;
  const known = ACTIVITY_LABELS[activity.action];
  if (known) return known;
  const words = activity.action.toLowerCase().replace(/_/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : activity.action;
}
