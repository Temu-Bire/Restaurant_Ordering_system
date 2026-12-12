import { Role } from '@app/contracts/roles.js';
import type { JwtPayload } from '@app/contracts/roles.js';

export type BranchAccessDecision =
  | { allowed: true }
  | { allowed: false; reason: string };

export function evaluateBranchAccess(
  user: JwtPayload,
  requestedBranchId: string | undefined,
): BranchAccessDecision {
  if (!requestedBranchId) {
    return { allowed: true };
  }

  if (user.globalRole === Role.SUPER_ADMIN || user.globalRole === Role.HQ_MANAGER) {
    return { allowed: true };
  }

  const memberships = user.branchMemberships ?? [];
  const hasStaffMembership = memberships.some((m) => m.role !== Role.CUSTOMER);

  if (user.globalRole === Role.CUSTOMER && !hasStaffMembership) {
    return { allowed: true };
  }

  if (memberships.length === 0) {
    return { allowed: true };
  }

  const isMember = memberships.some((m) => m.branchId === requestedBranchId);
  if (isMember) {
    return { allowed: true };
  }

  return { allowed: false, reason: 'User has no membership at the requested branch' };
}
