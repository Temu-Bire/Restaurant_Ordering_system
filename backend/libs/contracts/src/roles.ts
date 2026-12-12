/**
 * Legacy roles from the monolith.
 * Kept separate for migration and backward compatibility only.
 * Do not use for authorization in the microservices architecture.
 */
export enum LegacyRole {
  CUSTOMER = 'CUSTOMER',
  STAFF = 'STAFF',
  ADMIN = 'ADMIN',
}

/**
 * Granular roles for the microservices architecture.
 * Each service verifies the JWT and checks role/branch itself.
 * Never trust user headers from the gateway.
 */
export enum Role {
  ADMIN = 'ADMIN',       // Manage users, menu, stock, tables, reservations, reports, review moderation
  WAITER = 'WAITER',     // Walk-in/dine-in/takeaway orders, tables, assist payments, track status
  CHEF = 'CHEF',         // View/accept/prepare kitchen orders, update ingredient stock
  CUSTOMER = 'CUSTOMER', // Browse menu, order/pay, addresses, reservations, reviews
}

/**
 * Mapping from legacy monolith roles to new microservices roles.
 * ADMIN -> ADMIN, STAFF -> WAITER, CUSTOMER -> CUSTOMER.
 */
export const LEGACY_TO_NEW_ROLE: Record<LegacyRole, Role> = {
  [LegacyRole.ADMIN]: Role.ADMIN,
  [LegacyRole.STAFF]: Role.WAITER,
  [LegacyRole.CUSTOMER]: Role.CUSTOMER,
};

/**
 * Branch membership for a user.
 * Defines which branches a user can access and their role at each branch.
 */
export interface BranchMembership {
  branchId: string;
  role: Role;
  isDefault: boolean;
}

/**
 * JWT payload structure.
 * Every service verifies the JWT and checks role and branch itself.
 */
export interface JwtPayload {
  sub: string; // User ID
  email: string;
  globalRole: Role;
  branchMemberships?: BranchMembership[];
  iat?: number;
  exp?: number;
}

/**
 * Default branch ID constant.
 * Used when no branch is specified (for ADMIN global scope).
 * In event envelopes, branchId is null when the event is global.
 */
export const DEFAULT_BRANCH_ID = 'default';
