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

/** BRD Section 8: Admin/Owner manage sources, statuses and assignment rules. */
export function canManageSettings(role: string | undefined): boolean {
  return hasRole(role, 'ADMIN');
}

export function canImportLeads(role: string | undefined): boolean {
  return hasRole(role, 'MANAGER');
}

export function canExportLeads(role: string | undefined): boolean {
  return hasRole(role, 'MANAGER');
}

/** Performance/Social/Email marketing modules: managers and above (backend REPORT_READ + MARKETING_MANAGE). */
export function canViewMarketing(role: string | undefined): boolean {
  return hasRole(role, 'MANAGER');
}

export function canManageMarketing(role: string | undefined): boolean {
  return hasRole(role, 'MANAGER');
}

/** Attendance sheet: managers and above (backend REPORT_READ + ATTENDANCE_MANAGE). */
export function canManageAttendance(role: string | undefined): boolean {
  return hasRole(role, 'MANAGER');
}
