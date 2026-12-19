/**
 * The only attendance auto-calculation in the UI.
 * Available Days = Working Days - Leaves.
 * Mirror of backend AttendanceService.calculateAvailableDays — change payroll/leave
 * rules in both places together. Net pay and leave carry-forward stay manual.
 */
export function calculateAvailableDays(workingDays: number, leaves: number): number {
  return workingDays - leaves;
}
