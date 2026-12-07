import {
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { GqlExecutionContext } from '@nestjs/graphql';
import type { Request } from 'express';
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
 * JWT Verification Guard.
 * Every service verifies the JWT and checks role and branch itself.
 * Never trust user headers from the gateway.
 */
@Injectable()
export class JwtAuthGuard {
  private readonly logger = new Logger(JwtAuthGuard.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.get<boolean>(
      'isPublic',
      context.getHandler(),
    );
    if (isPublic) {
      return true;
    }

    const req = getHttpRequest(context);

    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      this.logger.warn('Missing or invalid Authorization header');
      throw new UnauthorizedException('Missing or invalid token');
    }

    const token = authHeader.substring(7);
    try {
      const payload = this.jwtService.verify<JwtPayload>(token, {
        secret: process.env.JWT_SECRET,
      });
      req.user = payload;
      return true;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      this.logger.warn(`JWT verification failed: ${message}`);
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}