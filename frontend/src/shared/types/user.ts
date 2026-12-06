/**
 * Role enum for the microservices architecture.
 * Each service verifies the JWT and checks role/branch itself.
 * Never trust user headers from the gateway.
 */
export const Role = {
  SUPER_ADMIN: "SUPER_ADMIN",        // Can manage all branches and settings
  HQ_MANAGER: "HQ_MANAGER",          // Can manage multiple branches
  BRANCH_MANAGER: "BRANCH_MANAGER",  // Can manage a single branch
  CASHIER: "CASHIER",                // Can process payments and orders
  WAITER: "WAITER",                  // Can take orders and manage tables
  CHEF: "CHEF",                      // Can manage kitchen tickets
  INVENTORY_CLERK: "INVENTORY_CLERK", // Can manage inventory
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
  [Role.HQ_MANAGER]: "HQ Manager",
  [Role.BRANCH_MANAGER]: "Branch Manager",
  [Role.CASHIER]: "Cashier",
  [Role.WAITER]: "Waiter",
  [Role.CHEF]: "Chef",
  [Role.INVENTORY_CLERK]: "Inventory Clerk",
  [Role.CUSTOMER]: "Customer",
};

export const roleOptions = (Object.keys(ROLE_LABEL) as Role[]).map((value) => ({
  value,
  label: ROLE_LABEL[value],
}));

export const ROLE_HIERARCHY: Record<Role, number> = {
  [Role.SUPER_ADMIN]: 8,
  [Role.HQ_MANAGER]: 7,
  [Role.BRANCH_MANAGER]: 6,
  [Role.CASHIER]: 5,
  [Role.WAITER]: 4,
  [Role.CHEF]: 3,
  [Role.INVENTORY_CLERK]: 2,
  [Role.CUSTOMER]: 1,
};

export function hasRole(userRole: Role, requiredRole: Role): boolean {
  return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[requiredRole];
}

export function isStaffRole(role: Role): boolean {
  return role !== Role.CUSTOMER;
}

export function isAdminRole(role: Role): boolean {
  return role === Role.SUPER_ADMIN || role === Role.HQ_MANAGER;
}

export function isBranchManagerOrAbove(role: Role): boolean {
  return role === Role.SUPER_ADMIN || role === Role.HQ_MANAGER || role === Role.BRANCH_MANAGER;
}