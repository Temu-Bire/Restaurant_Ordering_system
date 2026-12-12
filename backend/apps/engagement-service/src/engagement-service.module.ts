import { Module, OnModuleInit, Logger } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from '@app/common/auth/jwt-auth.guard.js';
import { CommonModule } from '@app/common/common.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { OutboxModule } from './outbox/outbox.module.js';
import { InboxModule } from './inbox/inbox.module.js';
import { MessagingModule } from '@app/messaging/messaging.module.js';
import { LoyaltyModule } from './loyalty/loyalty.module.js';
import { PromotionsModule } from './promotions/promotions.module.js';
import { ReviewsModule } from './reviews/reviews.module.js';
import { EventsModule } from './events/events.module.js';
import { EngagementServiceController } from './engagement-service.controller.js';
import { EngagementServiceService } from './engagement-service.service.js';
import { ConfigModule, ConfigService } from '@nestjs/config';

@Module({
  imports: [
    CommonModule,
    ConfigModule,
    PrismaModule,
    OutboxModule,
    InboxModule,
    MessagingModule,
    LoyaltyModule,
    PromotionsModule,
    ReviewsModule,
    EventsModule,
  ],
  controllers: [EngagementServiceController],
  providers: [EngagementServiceService, { provide: APP_GUARD, useClass: JwtAuthGuard }],
})
export class EngagementServiceModule implements OnModuleInit {
  private readonly logger = new Logger(EngagementServiceModule.name);

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    this.logger.log('Engagement Service module initialized');
    this.validateConfig();
  }

  private validateConfig() {
    if (!this.config.get('JWT_SECRET')) {
      this.logger.warn('JWT_SECRET not configured - authentication will not work');
    }
  }
}