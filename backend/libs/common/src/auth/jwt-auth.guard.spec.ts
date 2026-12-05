import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;
  let jwtService: JwtService;
  let reflector: Reflector;

  beforeEach(() => {
    jwtService = {
      verify: jest.fn(),
    } as any;
    reflector = {
      get: jest.fn(),
    } as any;
    guard = new JwtAuthGuard(jwtService, reflector);
  });

  it('should allow public routes', () => {
    reflector.get = jest.fn().mockReturnValue(true);
    const context = {
      getHandler: () => ({}),
      getContext: () => ({ req: { headers: {} } }),
      switchToHttp: () => ({ getRequest: () => ({ headers: {} }) }),
    } as any;

    expect(guard.canActivate(context)).toBe(true);
  });

  it('should reject missing authorization header', () => {
    reflector.get = jest.fn().mockReturnValue(undefined);
    const context = {
      getHandler: () => ({}),
      getContext: () => ({
        req: { headers: {} },
      }),
      switchToHttp: () => ({ getRequest: () => ({ headers: {} }) }),
    } as any;

    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
  });

  it('should accept valid Bearer token', () => {
    reflector.get = jest.fn().mockReturnValue(undefined);
    jwtService.verify = jest.fn().mockReturnValue({
      sub: 'user1',
      email: 'test@example.com',
      globalRole: 'CASHIER',
      branchMemberships: [{ branchId: 'b1', role: 'CASHIER', isDefault: true }],
    });

    const context = {
      getHandler: () => ({}),
      getContext: () => ({
        req: {
          headers: { authorization: 'Bearer valid-token' },
        },
      }),
      switchToHttp: () => ({ getRequest: () => ({ headers: { authorization: 'Bearer valid-token' } }) }),
    } as any;

    expect(guard.canActivate(context)).toBe(true);
    expect(jwtService.verify).toHaveBeenCalledWith('valid-token', {
      secret: process.env.JWT_SECRET,
    });
  });

  it('should reject invalid token', () => {
    reflector.get = jest.fn().mockReturnValue(undefined);
    jwtService.verify = jest.fn().mockImplementation(() => {
      throw new Error('invalid token');
    });

    const context = {
      getHandler: () => ({}),
      getContext: () => ({
        req: {
          headers: { authorization: 'Bearer invalid-token' },
        },
      }),
      switchToHttp: () => ({ getRequest: () => ({ headers: { authorization: 'Bearer invalid-token' } }) }),
    } as any;

    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
  });
});