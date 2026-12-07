import {
  Injectable,
  Logger,
  ForbiddenException,
} from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GqlExecutionContext } from '@nestjs/graphql';
import type { Request } from 'express';
import { Role } from '@app/contracts';
import type { JwtPayload } from '@app/contracts';

interface AuthenticatedRequest extends Request {
  user: JwtPayload;
}

function getHttpRequest(context: ExecutionContext): AuthenticatedRequest {
  if (typeof context.getType === 'function' && (context.getType() as string) === 'graphql') {
    return GqlExecutionContext.create(context).getContext().req as AuthenticatedRequest;
  }
  return context.switchToHttp().getRequest<AuthenticatedRequest>();
}

/**
 * Role Guard.
 * Checks that the authenticated user has one of the required roles.
 * Supports both globalRole and branch-scoped roles from JWT.
 */
@Injectable()
export class RolesGuard {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.get<Role[]>(
      'roles',
      context.getHandler(),
    );
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const req = getHttpRequest(context);
    const user = req.user;

    if (!user) {
      this.logger.warn('No user attached to request');
      throw new ForbiddenException('No authenticated user');
    }

    // Check global role first
    if (user.globalRole && requiredRoles.includes(user.globalRole)) {
      return true;
    }

    // Check branch-scoped roles
    const userRoles = user.branchMemberships?.map((m) => m.role) ?? [];
    const hasRole = requiredRoles.some((r) => userRoles.includes(r));

    if (!hasRole) {
      this.logger.warn(
        `User lacks required roles. Required: ${requiredRoles.join(', ')}, User roles: ${userRoles.join(', ')}`,
      );
      throw new ForbiddenException('Insufficient role permissions');
    }

    return true;
  }
}

/**
 * Branch Role Guard.
 * Checks that the user has a specific role at a specific branch.
 * The branchId can come from the request params, query, or body.
 */
@Injectable()
export class BranchRoleGuard {
  private readonly logger = new Logger(BranchRoleGuard.name);

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const config = this.reflector.get<{
      roles: Role[];
      branchIdParam?: string; // param name for branchId, defaults to 'branchId'
    }>('branchRole', context.getHandler());

    if (!config) {
      return true;
    }

    const req = getHttpRequest(context);
    const user = req.user;

    if (!user) {
      this.logger.warn('No user attached to request');
      throw new ForbiddenException('No authenticated user');
    }

    // SUPER_ADMIN and HQ_MANAGER can access all branches
    if (
      user.globalRole === Role.SUPER_ADMIN ||
      user.globalRole === Role.HQ_MANAGER
    ) {
      return true;
    }

    const branchId =
      req.params[config.branchIdParam ?? 'branchId'] ??
      req.query[config.branchIdParam ?? 'branchId'] ??
      (req.body as any)?.[config.branchIdParam ?? 'branchId'];

    if (!branchId) {
      this.logger.warn('No branchId in request');
      throw new ForbiddenException('Branch context required');
    }

    const membership = user.branchMemberships?.find(
      (m) => m.branchId === branchId,
    );

    if (!membership) {
      this.logger.warn(`User has no membership at branch ${branchId}`);
      throw new ForbiddenException('No access to this branch');
    }

    if (!config.roles.includes(membership.role)) {
      this.logger.warn(
        `User role ${membership.role} at branch ${branchId} not in required roles ${config.roles.join(', ')}`,
      );
      throw new ForbiddenException('Insufficient branch role');
    }

    return true;
  }
}