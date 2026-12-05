import { Module } from '@nestjs/common';
import { EngagementServiceController } from './engagement-service.controller.js';
import { EngagementServiceService } from './engagement-service.service.js';
import { LoyaltyModule } from './loyalty/loyalty.module.js';
import { PromotionsModule } from './promotions/promotions.module.js';
import { ReviewsModule } from './reviews/reviews.module.js';

@Module({
  imports: [LoyaltyModule, PromotionsModule, ReviewsModule],
  controllers: [EngagementServiceController],
  providers: [EngagementServiceService],
})
export class EngagementServiceModule {}
