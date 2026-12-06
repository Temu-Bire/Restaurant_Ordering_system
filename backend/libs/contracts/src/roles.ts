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
  SUPER_ADMIN = 'SUPER_ADMIN',        // Can manage all branches and settings
  HQ_MANAGER = 'HQ_MANAGER',          // Can manage multiple branches
  BRANCH_MANAGER = 'BRANCH_MANAGER', // Can manage a single branch
  CASHIER = 'CASHIER',                // Can process payments and orders
  WAITER = 'WAITER',                  // Can take orders and manage tables
  CHEF = 'CHEF',                      // Can manage kitchen tickets
  INVENTORY_CLERK = 'INVENTORY_CLERK', // Can manage inventory
  CUSTOMER = 'CUSTOMER',              // Can place orders, view own data
}

/**
 * Mapping from legacy monolith roles to new microservices roles.
 * ADMIN -> SUPER_ADMIN, STAFF -> CASHIER, CUSTOMER -> CUSTOMER.
 */
export const LEGACY_TO_NEW_ROLE: Record<LegacyRole, Role> = {
  [LegacyRole.ADMIN]: Role.SUPER_ADMIN,
  [LegacyRole.STAFF]: Role.CASHIER,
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
  branchMemberships: BranchMembership[];
  iat?: number;
  exp?: number;
}

/**
 * Default branch ID constant.
 * Used when no branch is specified (for SUPER_ADMIN / HQ_MANAGER global scope).
 * In event envelopes, branchId is null when the event is global.
 */
export const DEFAULT_BRANCH_ID = 'default';
