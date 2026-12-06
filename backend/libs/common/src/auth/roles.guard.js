var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var RolesGuard_1, BranchRoleGuard_1;
import { Injectable, Logger, ForbiddenException, } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { Role } from '@app/contracts';
let RolesGuard = RolesGuard_1 = class RolesGuard {
    reflector;
    logger = new Logger(RolesGuard_1.name);
    constructor(reflector) {
        this.reflector = reflector;
    }
    canActivate(context) {
        const requiredRoles = this.reflector.get('roles', context.getHandler());
        if (!requiredRoles || requiredRoles.length === 0) {
            return true;
        }
        const ctx = GqlExecutionContext.create(context);
        const req = ctx.getContext().req;
        const user = req.user;
        if (!user) {
            this.logger.warn('No user attached to request');
            throw new ForbiddenException('No authenticated user');
        }
        if (user.globalRole && requiredRoles.includes(user.globalRole)) {
            return true;
        }
        const userRoles = user.branchMemberships?.map((m) => m.role) ?? [];
        const hasRole = requiredRoles.some((r) => userRoles.includes(r));
        if (!hasRole) {
            this.logger.warn(`User lacks required roles. Required: ${requiredRoles.join(', ')}, User roles: ${userRoles.join(', ')}`);
            throw new ForbiddenException('Insufficient role permissions');
        }
        return true;
    }
};
RolesGuard = RolesGuard_1 = __decorate([
    Injectable()
], RolesGuard);
export { RolesGuard };
let BranchRoleGuard = BranchRoleGuard_1 = class BranchRoleGuard {
    reflector;
    logger = new Logger(BranchRoleGuard_1.name);
    constructor(reflector) {
        this.reflector = reflector;
    }
    canActivate(context) {
        const config = this.reflector.get('branchRole', context.getHandler());
        if (!config) {
            return true;
        }
        const ctx = GqlExecutionContext.create(context);
        const req = ctx.getContext().req;
        const user = req.user;
        if (!user) {
            this.logger.warn('No user attached to request');
            throw new ForbiddenException('No authenticated user');
        }
        if (user.globalRole === Role.SUPER_ADMIN ||
            user.globalRole === Role.HQ_MANAGER) {
            return true;
        }
        const branchId = req.params[config.branchIdParam ?? 'branchId'] ??
            req.query[config.branchIdParam ?? 'branchId'] ??
            req.body?.[config.branchIdParam ?? 'branchId'];
        if (!branchId) {
            this.logger.warn('No branchId in request');
            throw new ForbiddenException('Branch context required');
        }
        const membership = user.branchMemberships?.find((m) => m.branchId === branchId);
        if (!membership) {
            this.logger.warn(`User has no membership at branch ${branchId}`);
            throw new ForbiddenException('No access to this branch');
        }
        if (!config.roles.includes(membership.role)) {
            this.logger.warn(`User role ${membership.role} at branch ${branchId} not in required roles ${config.roles.join(', ')}`);
            throw new ForbiddenException('Insufficient branch role');
        }
        return true;
    }
};
BranchRoleGuard = BranchRoleGuard_1 = __decorate([
    Injectable()
], BranchRoleGuard);
export { BranchRoleGuard };
//# sourceMappingURL=roles.guard.js.map