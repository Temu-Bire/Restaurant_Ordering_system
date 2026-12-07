import { Role } from '@app/contracts/roles.js';

export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  address: string | null;
  avatarUrl: string | null;
  role: Role;
  globalRole: Role;
  isActive: boolean;
  branchId: string | null;
  branchMemberships: Array<{
    branchId: string;
    role: Role;
    isDefault: boolean;
  }>;
}

/**
 * Single response shape for every endpoint that returns a user.
 * `role` mirrors `globalRole` so the web client keeps the monolith contract.
 */
export function toPublicUser(user: any): PublicUser {
  const memberships: Array<{
    branchId: string;
    role: Role;
    isDefault: boolean;
  }> = (user.branchMemberships ?? []).map((membership: any) => ({
    branchId: membership.branchId,
    role: membership.role,
    isDefault: membership.isDefault,
  }));

  const defaultMembership =
    memberships.find((membership) => membership.isDefault) ?? memberships[0];

  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    address: user.address ?? null,
    avatarUrl: user.avatarUrl ?? null,
    role: user.globalRole,
    globalRole: user.globalRole,
    isActive: user.isActive,
    branchId: defaultMembership?.branchId ?? null,
    branchMemberships: memberships,
  };
}
