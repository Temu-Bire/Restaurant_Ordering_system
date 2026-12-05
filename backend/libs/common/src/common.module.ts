import { Module } from '@nestjs/common';
import { CommonService } from './common.service.js';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';
import { RolesGuard } from './auth/roles.guard.js';
import { BranchRoleGuard } from './auth/roles.guard.js';
import { LoggerService } from './logging/logger.service.js';
import { ConfigValidationService } from './config/config-validation.js';

@Module({
  providers: [
    CommonService,
    JwtAuthGuard,
    RolesGuard,
    BranchRoleGuard,
    LoggerService,
    ConfigValidationService,
  ],
  exports: [
    CommonService,
    JwtAuthGuard,
    RolesGuard,
    BranchRoleGuard,
    LoggerService,
    ConfigValidationService,
  ],
})
export class CommonModule {}
