import { Module } from '@nestjs/common';
import { EngagementEventConsumer } from './engagement-event.consumer.js';
import { LoyaltyModule } from '../loyalty/loyalty.module.js';
import { ReviewsModule } from '../reviews/reviews.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { OutboxModule } from '../outbox/outbox.module.js';
import { MessagingModule } from '@app/messaging/messaging.module.js';

@Module({
  imports: [
    LoyaltyModule,
    ReviewsModule,
    PrismaModule,
    OutboxModule,
    MessagingModule,
  ],
  providers: [EngagementEventConsumer],
  exports: [EngagementEventConsumer],
})
export class EventsModule {}