/**
 * Role enum for the microservices architecture.
 * Each service verifies the JWT and checks role/branch itself.
 * Never trust user headers from the gateway.
 */
export const Role = {
  SUPER_ADMIN: "SUPER_ADMIN",        // Can manage all branches and settings
  BRANCH_MANAGER: "BRANCH_MANAGER",  // Can manage a single branch
  WAITER: "WAITER",                  // Can take orders, manage tables, and process payments
  CHEF: "CHEF",                      // Can manage kitchen tickets
  CUSTOMER: "CUSTOMER",              // Can place orders, view own data
} as const;

export type Role = (typeof Role)[keyof typeof Role];

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  avatarUrl?: string | null;
  branchId?: string | null;
  branchMemberships?: Array<{ branchId: string; role: Role; isDefault: boolean }>;
}

export const ROLE_LABEL: Record<Role, string> = {
  [Role.SUPER_ADMIN]: "Super Admin",
  [Role.BRANCH_MANAGER]: "Branch Manager",
  [Role.WAITER]: "Waiter",
  [Role.CHEF]: "Chef",
  [Role.CUSTOMER]: "Customer",
};

export const roleOptions = (Object.keys(ROLE_LABEL) as Role[]).map((value) => ({
  value,
  label: ROLE_LABEL[value],
}));

export const ROLE_HIERARCHY: Record<Role, number> = {
  [Role.SUPER_ADMIN]: 5,
  [Role.BRANCH_MANAGER]: 4,
  [Role.WAITER]: 3,
  [Role.CHEF]: 2,
  [Role.CUSTOMER]: 1,
};

export function hasRole(userRole: Role, requiredRole: Role): boolean {
  return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[requiredRole];
}

export function isStaffRole(role: Role): boolean {
  return role !== Role.CUSTOMER;
}

export function isAdminRole(role: Role): boolean {
  return role === Role.SUPER_ADMIN;
}

export function isBranchManagerOrAbove(role: Role): boolean {
  return role === Role.SUPER_ADMIN || role === Role.BRANCH_MANAGER;
}