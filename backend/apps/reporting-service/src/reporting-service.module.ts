import { Module, OnModuleInit, Logger } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from '@app/common/auth/jwt-auth.guard.js';
import { CommonModule } from '@app/common/common.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { OutboxModule } from './outbox/outbox.module.js';
import { InboxModule } from './inbox/inbox.module.js';
import { MessagingModule } from '@app/messaging/messaging.module.js';
import { resolveReportingEventsExchange } from '@app/messaging/exchanges.js';
import { ReportsModule } from './reports/reports.module.js';
import { EventsModule } from './events/events.module.js';
import { ReportingServiceController } from './reporting-service.controller.js';
import { ReportingServiceService } from './reporting-service.service.js';
import { HealthController } from './health/health.controller.js';
import { ConfigModule, ConfigService } from '@nestjs/config';

@Module({
  imports: [
    CommonModule,
    ConfigModule,
    PrismaModule,
    OutboxModule,
    InboxModule,
    MessagingModule.forRoot(resolveReportingEventsExchange()),
    ReportsModule,
    EventsModule,
  ],
  controllers: [ReportingServiceController, HealthController],
  providers: [ReportingServiceService, { provide: APP_GUARD, useClass: JwtAuthGuard }],
})
export class ReportingServiceModule implements OnModuleInit {
  private readonly logger = new Logger(ReportingServiceModule.name);

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    this.logger.log('Reporting Service module initialized');
    this.validateConfig();
  }

  private validateConfig() {
    if (!this.config.get('JWT_SECRET')) {
      this.logger.warn('JWT_SECRET not configured - authentication will not work');
    }
  }
}