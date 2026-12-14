/**
 * Role enum for the microservices architecture.
 * Each service verifies the JWT and checks the global role itself.
 * Never trust user headers from the gateway.
 */
export const Role = {
  ADMIN: "ADMIN",       // Manages users, menu, stock, tables, reservations, reports, reviews
  WAITER: "WAITER",     // Takes walk-in/dine-in/takeaway orders, manages tables, assists payments
  CHEF: "CHEF",         // Manages kitchen tickets and ingredient stock
  CUSTOMER: "CUSTOMER", // Places orders, reservations and reviews
} as const;

export type Role = (typeof Role)[keyof typeof Role];

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  avatarUrl?: string | null;
}

export const ROLE_LABEL: Record<Role, string> = {
  [Role.ADMIN]: "Admin",
  [Role.WAITER]: "Waiter",
  [Role.CHEF]: "Chef",
  [Role.CUSTOMER]: "Customer",
};

export const roleOptions = (Object.keys(ROLE_LABEL) as Role[]).map((value) => ({
  value,
  label: ROLE_LABEL[value],
}));

export const ROLE_HIERARCHY: Record<Role, number> = {
  [Role.ADMIN]: 4,
  [Role.WAITER]: 3,
  [Role.CHEF]: 2,
  [Role.CUSTOMER]: 1,
};

/** Roles are exact: WAITER and CHEF are incomparable, and ADMIN does not
 *  perform WAITER/CHEF/CUSTOMER work (spec §2). Route access therefore
 *  requires an exact role match — no hierarchy inheritance. */
export function hasRole(userRole: Role, requiredRole: Role): boolean {
  return userRole === requiredRole;
}

export function isStaffRole(role: Role): boolean {
  return role !== Role.CUSTOMER;
}

export function isAdminRole(role: Role): boolean {
  return role === Role.ADMIN;
}
