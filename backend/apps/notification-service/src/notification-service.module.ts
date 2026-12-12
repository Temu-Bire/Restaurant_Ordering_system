import { Module, OnModuleInit, Logger } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from '@app/common/auth/jwt-auth.guard.js';
import { CommonModule } from '@app/common/common.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { OutboxModule } from './outbox/outbox.module.js';
import { InboxModule } from './inbox/inbox.module.js';
import { MessagingModule } from '@app/messaging/messaging.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { GatewaysModule } from './gateways/gateways.module.js';
import { DeliveryModule } from './delivery/delivery.module.js';
import { EventsModule } from './events/events.module.js';
import { NotificationServiceController } from './notification-service.controller.js';
import { NotificationServiceService } from './notification-service.service.js';
import { ConfigModule, ConfigService } from '@nestjs/config';

@Module({
  imports: [
    CommonModule,
    ConfigModule,
    PrismaModule,
    OutboxModule,
    InboxModule,
    MessagingModule,
    NotificationsModule,
    GatewaysModule,
    DeliveryModule,
    EventsModule,
  ],
  controllers: [NotificationServiceController],
  providers: [NotificationServiceService, { provide: APP_GUARD, useClass: JwtAuthGuard }],
})
export class NotificationServiceModule implements OnModuleInit {
  private readonly logger = new Logger(NotificationServiceModule.name);

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    this.logger.log('Notification Service module initialized');
    this.validateConfig();
  }

  private validateConfig() {
    if (!this.config.get('JWT_SECRET')) {
      this.logger.warn('JWT_SECRET not configured - authentication will not work');
    }
  }
}