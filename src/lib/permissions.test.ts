import { describe, expect, it } from 'vitest';
import {
  canAssignLeads, canCreateLeads, canDeleteLeads, canManageTeam, canReadAudit, canReadLeads,
  canUpdateLead, hasRole,
} from './permissions';

describe('UI role gates', () => {
  it('grants team management to owners and admins only', () => {
    expect(canManageTeam('OWNER')).toBe(true);
    expect(canManageTeam('ADMIN')).toBe(true);
    expect(canManageTeam('MANAGER')).toBe(false);
  });

  it('grants audit access to owners and admins only', () => {
    expect(canReadAudit('OWNER')).toBe(true);
    expect(canReadAudit('EMPLOYEE')).toBe(false);
  });

  it('gates lead actions by workspace role and ownership', () => {
    expect(canReadLeads('EMPLOYEE')).toBe(true);
    expect(canCreateLeads('EMPLOYEE')).toBe(true);
    expect(canUpdateLead('EMPLOYEE', true)).toBe(true);
    expect(canUpdateLead('EMPLOYEE', false)).toBe(false);
    expect(canUpdateLead('MANAGER', false)).toBe(true);
    expect(canAssignLeads('EMPLOYEE')).toBe(false);
    expect(canAssignLeads('MANAGER')).toBe(true);
    expect(canDeleteLeads('MANAGER')).toBe(false);
    expect(canDeleteLeads('ADMIN')).toBe(true);
  });

  it('denies access for unknown or missing roles', () => {
    expect(hasRole(undefined, 'EMPLOYEE')).toBe(false);
    expect(hasRole('GUEST', 'EMPLOYEE')).toBe(false);
  });
});
