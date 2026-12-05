/**
 * Role enum for the microservices architecture
 * Extends the monolith's Role (CUSTOMER, STAFF, ADMIN) with more granular roles
 */
export enum Role {
  // Existing roles from monolith
  CUSTOMER = 'CUSTOMER',
  STAFF = 'STAFF',
  ADMIN = 'ADMIN',

  // New granular roles for microservices
  SUPER_ADMIN = 'SUPER_ADMIN',        // Can manage all branches and settings
  HQ_MANAGER = 'HQ_MANAGER',          // Can manage multiple branches
  BRANCH_MANAGER = 'BRANCH_MANAGER', // Can manage a single branch
  CASHIER = 'CASHIER',                // Can process payments and orders
  WAITER = 'WAITER',                  // Can take orders and manage tables
  CHEF = 'CHEF',                      // Can manage kitchen tickets
  INVENTORY_CLERK = 'INVENTORY_CLERK', // Can manage inventory
}

/**
 * Mapping from old monolith roles to new microservices roles
 * Used for migration and backward compatibility
 */
export const ROLE_MAPPING: Record<string, Role[]> = {
  CUSTOMER: [Role.CUSTOMER],
  STAFF: [
    Role.BRANCH_MANAGER,
    Role.CASHIER,
    Role.WAITER,
    Role.CHEF,
    Role.INVENTORY_CLERK,
  ],
  ADMIN: [Role.SUPER_ADMIN, Role.HQ_MANAGER],
};

/**
 * Reverse mapping from new roles to old monolith roles
 * Used for JWT compatibility during migration
 */
export const REVERSE_ROLE_MAPPING: Record<Role, string> = {
  [Role.CUSTOMER]: 'CUSTOMER',
  [Role.STAFF]: 'STAFF',
  [Role.ADMIN]: 'ADMIN',
  [Role.SUPER_ADMIN]: 'ADMIN',
  [Role.HQ_MANAGER]: 'ADMIN',
  [Role.BRANCH_MANAGER]: 'STAFF',
  [Role.CASHIER]: 'STAFF',
  [Role.WAITER]: 'STAFF',
  [Role.CHEF]: 'STAFF',
  [Role.INVENTORY_CLERK]: 'STAFF',
};

/**
 * Branch membership for a user
 * Defines which branches a user can access and their role at each branch
 */
export interface BranchMembership {
  branchId: string;
  role: Role;
  isDefault: boolean;
}

/**
 * JWT payload structure
 * Includes user ID, role, and branch memberships
 */
export interface JwtPayload {
  sub: string; // User ID
  email: string;
  role: Role;
  branchMemberships: BranchMembership[];
  iat?: number;
  exp?: number;
}

/**
 * Default branch ID constant
 * Used when no branch is specified (for super admins or HQ managers)
 */
export const DEFAULT_BRANCH_ID = 'default';
