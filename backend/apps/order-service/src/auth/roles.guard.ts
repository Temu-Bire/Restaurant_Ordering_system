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
    const user = (req as any).user as { globalRole?: Role } | undefined;

    if (!user) {
      this.logger.warn('No user attached to request');
      throw new ForbiddenException('No authenticated user');
    }

    if (user.globalRole === Role.ADMIN) {
      return true;
    }

    const hasRole = user.globalRole
      ? requiredRoles.includes(user.globalRole)
      : false;

    if (!hasRole) {
      this.logger.warn(
        `User lacks required roles. Required: ${requiredRoles.join(', ')}, User role: ${user.globalRole ?? 'none'}`,
      );
      throw new ForbiddenException('Insufficient role permissions');
    }

    return true;
  }
}
