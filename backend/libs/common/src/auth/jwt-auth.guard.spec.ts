import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';

function httpContext(request: Record<string, unknown>): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    getType: () => 'http',
    getArgs: () => [],
    getArgByIndex: () => undefined,
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => ({}),
      getNext: () => undefined,
    }),
    switchToRpc: () => ({}) as any,
    switchToWs: () => ({}) as any,
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;
  let jwtService: JwtService;
  let reflector: Reflector;

  beforeEach(() => {
    jwtService = {
      verify: vi.fn(),
    } as any;
    reflector = {
      get: vi.fn(),
    } as any;
    guard = new JwtAuthGuard(jwtService, reflector);
  });

  it('should allow public routes', () => {
    reflector.get = vi.fn().mockReturnValue(true);

    expect(guard.canActivate(httpContext({ headers: {} }))).toBe(true);
  });

  it('should reject missing authorization header', () => {
    reflector.get = vi.fn().mockReturnValue(undefined);

    expect(() => guard.canActivate(httpContext({ headers: {} }))).toThrow(
      UnauthorizedException,
    );
  });

  it('should accept valid Bearer token', () => {
    reflector.get = vi.fn().mockReturnValue(undefined);
    jwtService.verify = vi.fn().mockReturnValue({
      sub: 'user1',
      email: 'test@example.com',
      globalRole: 'CASHIER',
      branchMemberships: [{ branchId: 'b1', role: 'CASHIER', isDefault: true }],
    });

    const context = httpContext({
      headers: { authorization: 'Bearer valid-token' },
    });

    expect(guard.canActivate(context)).toBe(true);
    expect(jwtService.verify).toHaveBeenCalledWith('valid-token', {
      secret: process.env.JWT_SECRET,
    });
  });

  it('should reject invalid token', () => {
    reflector.get = vi.fn().mockReturnValue(undefined);
    jwtService.verify = vi.fn().mockImplementation(() => {
      throw new Error('invalid token');
    });

    const context = httpContext({
      headers: { authorization: 'Bearer invalid-token' },
    });

    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
  });
});
