import { Module } from '@nestjs/common';
import { NotificationEventConsumer } from './notification-event.consumer.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { GatewaysModule } from '../gateways/gateways.module.js';
import { DeliveryModule } from '../delivery/delivery.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { OutboxModule } from '../outbox/outbox.module.js';
import { MessagingModule } from '@app/messaging/messaging.module.js';

@Module({
  imports: [
    NotificationsModule,
    GatewaysModule,
    DeliveryModule,
    PrismaModule,
    OutboxModule,
    MessagingModule,
  ],
  providers: [NotificationEventConsumer],
  exports: [NotificationEventConsumer],
})
export class EventsModule {}