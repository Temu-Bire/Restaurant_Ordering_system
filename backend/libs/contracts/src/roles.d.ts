export declare enum LegacyRole {
    CUSTOMER = "CUSTOMER",
    STAFF = "STAFF",
    ADMIN = "ADMIN"
}
export declare enum Role {
    SUPER_ADMIN = "SUPER_ADMIN",
    HQ_MANAGER = "HQ_MANAGER",
    BRANCH_MANAGER = "BRANCH_MANAGER",
    CASHIER = "CASHIER",
    WAITER = "WAITER",
    CHEF = "CHEF",
    INVENTORY_CLERK = "INVENTORY_CLERK",
    CUSTOMER = "CUSTOMER"
}
export declare const LEGACY_TO_NEW_ROLE: Record<LegacyRole, Role>;
export interface BranchMembership {
    branchId: string;
    role: Role;
    isDefault: boolean;
}
export interface JwtPayload {
    sub: string;
    email: string;
    globalRole: Role;
    branchMemberships: BranchMembership[];
    iat?: number;
    exp?: number;
}
export declare const DEFAULT_BRANCH_ID = "default";
