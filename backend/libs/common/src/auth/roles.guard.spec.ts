import { vi } from 'vitest';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { RolesGuard } from './roles.guard.js';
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
    reflector.get = vi.fn().mockReturnValue([Role.ADMIN]);
    const context = createMockContext({
      user: { globalRole: Role.ADMIN },
    });
    expect(guard.canActivate(context)).toBe(true);
  });

  it('should allow when user global role matches required role', () => {
    reflector.get = vi.fn().mockReturnValue([Role.WAITER]);
    const context = createMockContext({
      user: { globalRole: Role.WAITER },
    });
    expect(guard.canActivate(context)).toBe(true);
  });

  it('should forbid when user lacks required role', () => {
    reflector.get = vi.fn().mockReturnValue([Role.ADMIN]);
    const context = createMockContext({
      user: { globalRole: Role.CUSTOMER },
    });
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('should forbid when no user attached', () => {
    reflector.get = vi.fn().mockReturnValue([Role.WAITER]);
    const context = createMockContext({});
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
