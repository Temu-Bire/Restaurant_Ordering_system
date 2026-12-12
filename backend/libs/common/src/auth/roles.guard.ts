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

    if (user.globalRole && requiredRoles.includes(user.globalRole)) {
      return true;
    }

    this.logger.warn(
      `User lacks required roles. Required: ${requiredRoles.join(', ')}, User role: ${user.globalRole ?? 'none'}`,
    );
    throw new ForbiddenException('Insufficient role permissions');
  }
}
