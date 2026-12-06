import {
  SetMetadata,
  createParamDecorator,
  ExecutionContext,
} from '@nestjs/common';
import { Request } from 'express';
import { Role, JwtPayload } from '@app/contracts/roles.js';

export const ROLES_KEY = 'roles';
export const BRANCH_ROLE_KEY = 'branchRole';

/**
 * Decorator to mark a route as requiring specific roles.
 * Usage: @Roles(Role.CASHIER, Role.BRANCH_MANAGER)
 */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/**
 * Decorator to mark a route as requiring a specific role at a specific branch.
 * Usage: @BranchRole({ roles: [Role.CASHIER], branchIdParam: 'branchId' })
 */
export const BranchRole = (config: {
  roles: Role[];
  branchIdParam?: string;
}) => SetMetadata(BRANCH_ROLE_KEY, config);

/**
 * Inject the current authenticated user from the verified JWT.
 * Usage: @CurrentUser() user: JwtPayload
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): JwtPayload => {
    const req = ctx.switchToHttp().getRequest<{ user?: JwtPayload }>();
    return req.user!;
  },
);

/**
 * Inject the branchId resolved from the x-branch-id request header.
 * Usage: @CurrentBranch() branchId: string
 */
export const CurrentBranch = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string | undefined => {
    const req = ctx.switchToHttp().getRequest<Request>();
    return req.headers['x-branch-id'] as string | undefined;
  },
);

/**
 * Inject the correlation id from the request headers.
 * Usage: @CorrelationId() correlationId: string
 */
export const CorrelationId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const req = ctx.switchToHttp().getRequest<Request>();
    return (
      (req.headers['x-correlation-id'] as string) ??
      (req.headers['x-request-id'] as string) ??
      ''
    );
  },
);
