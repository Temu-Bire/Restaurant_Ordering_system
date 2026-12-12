import { Module, OnModuleInit, Logger } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from '@app/common/auth/jwt-auth.guard.js';
import { CommonModule } from '@app/common/common.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { OutboxModule } from './outbox/outbox.module.js';
import { InboxModule } from './inbox/inbox.module.js';
import { MessagingModule } from '@app/messaging/messaging.module.js';
import { EmployeesModule } from './employees/employees.module.js';
import { ShiftsModule } from './shifts/shifts.module.js';
import { AttendanceModule } from './attendance/attendance.module.js';
import { EventsModule } from './events/events.module.js';
import { WorkforceServiceController } from './workforce-service.controller.js';
import { WorkforceServiceService } from './workforce-service.service.js';
import { ConfigModule, ConfigService } from '@nestjs/config';

@Module({
  imports: [
    CommonModule,
    ConfigModule,
    PrismaModule,
    OutboxModule,
    InboxModule,
    MessagingModule,
    EmployeesModule,
    ShiftsModule,
    AttendanceModule,
    EventsModule,
  ],
  controllers: [WorkforceServiceController],
  providers: [WorkforceServiceService, { provide: APP_GUARD, useClass: JwtAuthGuard }],
})
export class WorkforceServiceModule implements OnModuleInit {
  private readonly logger = new Logger(WorkforceServiceModule.name);

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    this.logger.log('Workforce Service module initialized');
    this.validateConfig();
  }

  private validateConfig() {
    if (!this.config.get('JWT_SECRET')) {
      this.logger.warn('JWT_SECRET not configured - authentication will not work');
    }
  }
}