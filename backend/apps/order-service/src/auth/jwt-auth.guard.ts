import {
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { JwtPayload } from '@app/contracts/roles.js';

@Injectable()
export class JwtAuthGuard {
  private readonly logger = new Logger(JwtAuthGuard.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly reflector: Reflector,
    private readonly config: ConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic =
      this.reflector.get<boolean>(IS_PUBLIC_KEY, context.getHandler()) ??
      this.reflector.get<boolean>(IS_PUBLIC_KEY, context.getClass());
    if (isPublic) {
      return true;
    }

    const ctx = context.switchToHttp();
    const req = ctx.getRequest<Request>();

    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      this.logger.warn('Missing or invalid Authorization header');
      throw new UnauthorizedException('Missing or invalid token');
    }

    const token = authHeader.substring(7);
    try {
      const secret = this.config.get<string>('jwt.secret') ?? process.env.JWT_SECRET;
      const payload = this.jwtService.verify<JwtPayload>(token, { secret });
      (req as any).user = payload;
      return true;
    } catch (err: any) {
      this.logger.warn(`JWT verification failed: ${err.message}`);
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}

const IS_PUBLIC_KEY = 'isPublic';
