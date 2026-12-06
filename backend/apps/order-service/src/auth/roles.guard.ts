import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { Role } from '@app/contracts/roles.js';

export const ROLES_KEY = 'roles';
export const BRANCH_ROLE_KEY = 'branchRole';

/**
 * Role Guard.
 * Checks that the authenticated user has one of the required roles.
 * Supports both globalRole and branch-scoped roles from the JWT.
 * SUPER_ADMIN / HQ_MANAGER are treated as having every role.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.get<Role[]>(
      ROLES_KEY,
      context.getHandler(),
    );
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const req = context.switchToHttp().getRequest<Request>();
    const user = req['user'] as {
      globalRole?: Role;
      branchMemberships?: Array<{ role: Role; branchId: string }>;
    } | undefined;

    if (!user) {
      this.logger.warn('No user attached to request');
      throw new ForbiddenException('No authenticated user');
    }

    // Global admins have every role.
    if (
      user.globalRole === Role.SUPER_ADMIN ||
      user.globalRole === Role.HQ_MANAGER
    ) {
      return true;
    }

    const userRoles = user.branchMemberships?.map((m) => m.role) ?? [];
    const hasRole = requiredRoles.some((r) => userRoles.includes(r));

    if (!hasRole) {
      this.logger.warn(
        `User lacks required roles. Required: ${requiredRoles.join(', ')}, User roles: ${userRoles.join(
          ', ',
        )}`,
      );
      throw new ForbiddenException('Insufficient role permissions');
    }

    return true;
  }
}

/**
 * Branch Role Guard.
 * Checks that the user has a specific role at a specific branch.
 * The branchId is resolved from the x-branch-id header, or from the named
 * param/query/body field.
 */
@Injectable()
export class BranchRoleGuard implements CanActivate {
  private readonly logger = new Logger(BranchRoleGuard.name);

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const config = this.reflector.get<{
      roles: Role[];
      branchIdParam?: string;
    }>(BRANCH_ROLE_KEY, context.getHandler());

    if (!config) {
      return true;
    }

    const req = context.switchToHttp().getRequest<Request>();
    const user = req['user'] as {
      globalRole?: Role;
      branchMemberships?: Array<{ role: Role; branchId: string }>;
    } | undefined;

    if (!user) {
      this.logger.warn('No user attached to request');
      throw new ForbiddenException('No authenticated user');
    }

    // SUPER_ADMIN and HQ_MANAGER can access all branches.
    if (
      user.globalRole === Role.SUPER_ADMIN ||
      user.globalRole === Role.HQ_MANAGER
    ) {
      return true;
    }

    const branchId =
      (req.headers['x-branch-id'] as string) ??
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
        `User role ${membership.role} at branch ${branchId} not in required roles ${config.roles.join(
          ', ',
        )}`,
      );
      throw new ForbiddenException('Insufficient branch role');
    }

    return true;
  }
}
