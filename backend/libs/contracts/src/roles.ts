export enum LegacyRole {
  CUSTOMER = 'CUSTOMER',
  STAFF = 'STAFF',
  ADMIN = 'ADMIN',
}

export enum Role {
  ADMIN = 'ADMIN',
  WAITER = 'WAITER',
  CHEF = 'CHEF',
  CUSTOMER = 'CUSTOMER',
}

export const LEGACY_TO_NEW_ROLE: Record<LegacyRole, Role> = {
  [LegacyRole.ADMIN]: Role.ADMIN,
  [LegacyRole.STAFF]: Role.WAITER,
  [LegacyRole.CUSTOMER]: Role.CUSTOMER,
};

export interface JwtPayload {
  sub: string;
  email: string;
  globalRole: Role;
  iat?: number;
  exp?: number;
}
