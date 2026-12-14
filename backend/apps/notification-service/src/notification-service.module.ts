import { Module } from '@nestjs/common';
import { CommonModule } from '@app/common/common.module.js';
import { MessagingModule } from '@app/messaging/messaging.module.js';
import { resolveNotificationEventsExchange } from '@app/messaging/exchanges.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { OutboxModule } from './outbox/outbox.module.js';
import { InboxModule } from './inbox/inbox.module.js';
import { GatewayModule } from './gateway/gateway.module.js';
import { EmailModule } from './email/email.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { EventsModule } from './events/events.module.js';
import { HealthController } from './health/health.controller.js';

@Module({
  imports: [
    CommonModule,
    PrismaModule,
    OutboxModule,
    InboxModule,
    MessagingModule.forRoot(resolveNotificationEventsExchange()),
    GatewayModule,
    EmailModule,
    NotificationsModule,
    EventsModule,
  ],
  controllers: [HealthController],
})
export class NotificationServiceModule {}
