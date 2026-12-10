import { Module, Global } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { CommonService } from './common.service.js';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';
import { RolesGuard } from './auth/roles.guard.js';
import { BranchRoleGuard } from './auth/roles.guard.js';
import { StructuredLoggerService } from './logging/logger.service.js';
import { ConfigValidationService } from './config/config-validation.js';

@Global()
@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? 'dev-secret',
      signOptions: { expiresIn: '1h' },
    }),
  ],
  providers: [
    CommonService,
    JwtAuthGuard,
    RolesGuard,
    BranchRoleGuard,
    StructuredLoggerService,
    ConfigValidationService,
  ],
  exports: [
    JwtModule,
    CommonService,
    JwtAuthGuard,
    RolesGuard,
    BranchRoleGuard,
    StructuredLoggerService,
    ConfigValidationService,
  ],
})
export class CommonModule {}
