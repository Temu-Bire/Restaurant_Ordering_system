import { vi } from 'vitest';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { RolesGuard } from './roles.guard.js';
import { BranchRoleGuard } from './roles.guard.js';
import { Reflector } from '@nestjs/core';
import { Role } from '@app/contracts';

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = {
      get: vi.fn(),
    } as any;
    guard = new RolesGuard(reflector);
  });

  it('should allow when no roles required', () => {
    reflector.get = vi.fn().mockReturnValue([]);
    const context = createMockContext({});
    expect(guard.canActivate(context)).toBe(true);
  });

  it('should allow when user has matching global role', () => {
    reflector.get = vi.fn().mockReturnValue([Role.SUPER_ADMIN]);
    const context = createMockContext({
      user: { globalRole: Role.SUPER_ADMIN, branchMemberships: [] },
    });
    expect(guard.canActivate(context)).toBe(true);
  });

  it('should allow when user has matching branch role', () => {
    reflector.get = vi.fn().mockReturnValue([Role.WAITER]);
    const context = createMockContext({
      user: {
        globalRole: Role.CUSTOMER,
        branchMemberships: [{ role: Role.WAITER, branchId: 'b1' }],
      },
    });
    expect(guard.canActivate(context)).toBe(true);
  });

  it('should forbid when user lacks required role', () => {
    reflector.get = vi.fn().mockReturnValue([Role.SUPER_ADMIN]);
    const context = createMockContext({
      user: {
        globalRole: Role.CUSTOMER,
        branchMemberships: [{ role: Role.WAITER, branchId: 'b1' }],
      },
    });
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('should forbid when no user attached', () => {
    reflector.get = vi.fn().mockReturnValue([Role.WAITER]);
    const context = createMockContext({});
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });
});

describe('BranchRoleGuard', () => {
  let guard: BranchRoleGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = {
      get: vi.fn(),
    } as any;
    guard = new BranchRoleGuard(reflector);
  });

  it('should allow SUPER_ADMIN any branch', () => {
    reflector.get = vi.fn().mockReturnValue({
      roles: [Role.WAITER],
      branchIdParam: 'branchId',
    });
    const context = createMockContext({
      user: { globalRole: Role.SUPER_ADMIN, branchMemberships: [] },
      params: { branchId: 'b1' },
    });
    expect(guard.canActivate(context)).toBe(true);
  });

  it('should deny a non-admin global role at a foreign branch', () => {
    reflector.get = vi.fn().mockReturnValue({
      roles: [Role.WAITER],
      branchIdParam: 'branchId',
    });
    const context = createMockContext({
      user: { globalRole: Role.BRANCH_MANAGER, branchMemberships: [{ role: Role.WAITER, branchId: 'b2', isDefault: true }] },
      params: { branchId: 'b1' },
    });
    expect(() => guard.canActivate(context)).toThrow();
  });

  it('should allow user with matching role at branch', () => {
    reflector.get = vi.fn().mockReturnValue({
      roles: [Role.WAITER],
      branchIdParam: 'branchId',
    });
    const context = createMockContext({
      user: {
        globalRole: Role.CUSTOMER,
        branchMemberships: [{ role: Role.WAITER, branchId: 'b1', isDefault: true }],
      },
      params: { branchId: 'b1' },
    });
    expect(guard.canActivate(context)).toBe(true);
  });

  it('should forbid wrong branch', () => {
    reflector.get = vi.fn().mockReturnValue({
      roles: [Role.WAITER],
      branchIdParam: 'branchId',
    });
    const context = createMockContext({
      user: {
        globalRole: Role.CUSTOMER,
        branchMemberships: [{ role: Role.WAITER, branchId: 'b1', isDefault: true }],
      },
      params: { branchId: 'b2' }, // different branch
    });
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('should forbid wrong role at branch', () => {
    reflector.get = vi.fn().mockReturnValue({
      roles: [Role.CHEF],
      branchIdParam: 'branchId',
    });
    const context = createMockContext({
      user: {
        globalRole: Role.CUSTOMER,
        branchMemberships: [{ role: Role.WAITER, branchId: 'b1', isDefault: true }],
      },
      params: { branchId: 'b1' },
    });
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('should forbid no branch membership', () => {
    reflector.get = vi.fn().mockReturnValue({
      roles: [Role.WAITER],
      branchIdParam: 'branchId',
    });
    const context = createMockContext({
      user: {
        globalRole: Role.CUSTOMER,
        branchMemberships: [],
      },
      params: { branchId: 'b1' },
    });
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });
});

function createMockContext(overrides: {
  user?: any;
  params?: Record<string, string>;
  query?: Record<string, any>;
  body?: any;
}): ExecutionContext {
  const req = {
    headers: {},
    params: overrides.params ?? {},
    query: overrides.query ?? {},
    body: overrides.body ?? {},
    user: overrides.user,
  } as any;

  return {
    getHandler: () => ({}),
    getContext: () => ({ req }),
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}