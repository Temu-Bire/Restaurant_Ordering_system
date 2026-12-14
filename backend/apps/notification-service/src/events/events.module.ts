import { Module } from '@nestjs/common';
import { MessagingModule } from '@app/messaging/messaging.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { NotificationEventConsumer } from './notification-event.consumer.js';

@Module({
  imports: [MessagingModule, NotificationsModule],
  providers: [NotificationEventConsumer],
})
export class EventsModule {}
