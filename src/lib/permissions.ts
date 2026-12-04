type Role = 'OWNER' | 'ADMIN' | 'MANAGER' | 'EMPLOYEE';

const roleRank: Record<Role, number> = {
  OWNER: 4,
  ADMIN: 3,
  MANAGER: 2,
  EMPLOYEE: 1,
};

export function hasRole(role: string | undefined, minimum: Role): boolean {
  if (!role || !(role in roleRank)) {
    return false;
  }
  return roleRank[role as Role] >= roleRank[minimum];
}

export function canManageTeam(role: string | undefined): boolean {
  return hasRole(role, 'ADMIN');
}

export function canReadAudit(role: string | undefined): boolean {
  return hasRole(role, 'ADMIN');
}

export function canReadLeads(role: string | undefined): boolean {
  return hasRole(role, 'EMPLOYEE');
}

export function canCreateLeads(role: string | undefined): boolean {
  return hasRole(role, 'EMPLOYEE');
}

export function canUpdateLead(role: string | undefined, isOwner: boolean): boolean {
  return hasRole(role, 'MANAGER') || (hasRole(role, 'EMPLOYEE') && isOwner);
}

export function canAssignLeads(role: string | undefined): boolean {
  return hasRole(role, 'MANAGER');
}

export function canDeleteLeads(role: string | undefined): boolean {
  return hasRole(role, 'ADMIN');
}
