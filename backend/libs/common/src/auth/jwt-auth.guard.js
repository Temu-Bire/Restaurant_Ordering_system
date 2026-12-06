var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var JwtAuthGuard_1;
import { Injectable, Logger, UnauthorizedException, } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
let JwtAuthGuard = JwtAuthGuard_1 = class JwtAuthGuard {
    jwtService;
    reflector;
    logger = new Logger(JwtAuthGuard_1.name);
    constructor(jwtService, reflector) {
        this.jwtService = jwtService;
        this.reflector = reflector;
    }
    canActivate(context) {
        const isPublic = this.reflector.get('isPublic', context.getHandler());
        if (isPublic) {
            return true;
        }
        const ctx = GqlExecutionContext.create(context);
        const req = ctx.getContext().req;
        const authHeader = req.headers.authorization;
        if (!authHeader?.startsWith('Bearer ')) {
            this.logger.warn('Missing or invalid Authorization header');
            throw new UnauthorizedException('Missing or invalid token');
        }
        const token = authHeader.substring(7);
        try {
            const payload = this.jwtService.verify(token, {
                secret: process.env.JWT_SECRET,
            });
            req.user = payload;
            return true;
        }
        catch (err) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            this.logger.warn(`JWT verification failed: ${message}`);
            throw new UnauthorizedException('Invalid or expired token');
        }
    }
};
JwtAuthGuard = JwtAuthGuard_1 = __decorate([
    Injectable()
], JwtAuthGuard);
export { JwtAuthGuard };
//# sourceMappingURL=jwt-auth.guard.js.map