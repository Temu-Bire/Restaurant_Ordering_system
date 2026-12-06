var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { CommonService } from './common.service.js';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';
import { RolesGuard } from './auth/roles.guard.js';
import { BranchRoleGuard } from './auth/roles.guard.js';
import { StructuredLoggerService } from './logging/logger.service.js';
import { ConfigValidationService } from './config/config-validation.js';
let CommonModule = class CommonModule {
};
CommonModule = __decorate([
    Module({
        providers: [
            CommonService,
            JwtAuthGuard,
            RolesGuard,
            BranchRoleGuard,
            StructuredLoggerService,
            ConfigValidationService,
        ],
        exports: [
            CommonService,
            JwtAuthGuard,
            RolesGuard,
            BranchRoleGuard,
            StructuredLoggerService,
            ConfigValidationService,
        ],
    })
], CommonModule);
export { CommonModule };
//# sourceMappingURL=common.module.js.map