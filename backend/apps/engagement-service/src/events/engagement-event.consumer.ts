import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { MessagingService } from '@app/messaging/messaging.service.js';
import { LoyaltyService } from '../loyalty/loyalty.service.js';
import { ReviewsService } from '../reviews/reviews.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';

interface OrderCompletedData {
  orderId: string;
  orderNumber: number;
  customerId: string;
  branchId: string;
  completedAt: string;
  total: string;
}

interface OrderCancelledData {
  orderId: string;
  orderNumber: number;
  customerId: string;
  branchId: string;
  cancelledAt: string;
  reason?: string;
}

interface UserRegisteredData {
  userId: string;
  email: string;
  fullName: string;
  globalRole: string;
  branchMemberships: Array<{ branchId: string; role: string; isDefault: boolean }>;
}

interface UserDisabledData {
  userId: string;
  disabledBy: string;
  disabledAt: string;
}

@Injectable()
export class EngagementEventConsumer implements OnModuleInit {
  private readonly logger = new Logger(EngagementEventConsumer.name);

  constructor(
    private readonly messaging: MessagingService,
    private readonly loyaltyService: LoyaltyService,
    private readonly reviewsService: ReviewsService,
    private readonly prisma: PrismaService,
    private readonly transactionalOutbox: TransactionalOutbox,
  ) {}

  async onModuleInit(): Promise<void> {
    const exchange = 'engagement.events';

    // Consume order.completed from Order Service
    await this.messaging.subscribe(
      exchange,
      'engagement-service-order-completed',
      EVENT_NAMES.ORDER_COMPLETED,
      async (event: any) => {
        this.logger.log(`Processing order.completed: ${event.id}`);
        await this.handleOrderCompleted(event.data, event.correlationId, event.branchId);
      },
      'engagement-service',
    );

    // Consume order.cancelled from Order Service
    await this.messaging.subscribe(
      exchange,
      'engagement-service-order-cancelled',
      EVENT_NAMES.ORDER_CANCELLED,
      async (event: any) => {
        this.logger.log(`Processing order.cancelled: ${event.id}`);
        await this.handleOrderCancelled(event.data, event.correlationId, event.branchId);
      },
      'engagement-service',
    );

    // Consume user.registered from Identity Service
    await this.messaging.subscribe(
      exchange,
      'engagement-service-user-registered',
      EVENT_NAMES.USER_REGISTERED,
      async (event: any) => {
        this.logger.log(`Processing user.registered: ${event.id}`);
        await this.handleUserRegistered(event.data, event.correlationId, event.branchId);
      },
      'engagement-service',
    );

    // Consume user.disabled from Identity Service
    await this.messaging.subscribe(
      exchange,
      'engagement-service-user-disabled',
      EVENT_NAMES.USER_DISABLED,
      async (event: any) => {
        this.logger.log(`Processing user.disabled: ${event.id}`);
        await this.handleUserDisabled(event.data, event.correlationId, event.branchId);
      },
      'engagement-service',
    );
  }

  private async handleOrderCompleted(
    data: OrderCompletedData,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    const orderTotal = parseFloat(data.total);
    
    // Award points for completed order
    const result = await this.loyaltyService.awardPointsForOrder(
      data.customerId,
      data.branchId,
      data.orderId,
      orderTotal,
      correlationId,
    );

    if (result) {
      // Publish engagement.points-awarded event
      await this.publishPointsAwarded(
        result.account.id,
        data.customerId,
        data.branchId,
        result.transaction.points,
        data.orderId,
        correlationId,
      );
    }
  }

  private async handleOrderCancelled(
    data: OrderCancelledData,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    // Reverse points for cancelled order
    await this.loyaltyService.handleOrderCancelled(data.orderId);

    // Publish engagement.points-reversed event (if needed)
    // For now, just log
    this.logger.log(`Points reversed for cancelled order ${data.orderId}`);
  }

  private async handleUserRegistered(
    data: UserRegisteredData,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    // Create loyalty accounts for each branch membership if customer role
    const customerRoles = ['CUSTOMER'];
    
    for (const membership of data.branchMemberships) {
      if (customerRoles.includes(membership.role)) {
        // Check if loyalty account already exists
        const existing = await this.loyaltyService.findByUserId(data.userId, membership.branchId);
        if (!existing) {
          await this.loyaltyService.createAccount({
            userId: data.userId,
            branchId: membership.branchId,
            pointsBalance: 0,
            tier: 'BRONZE',
          });
        }
      }
    }
  }

  private async handleUserDisabled(
    data: UserDisabledData,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    // Deactivate all loyalty accounts for this user
    const accounts = await this.prisma.loyaltyAccount.findMany({
      where: { userId: data.userId, isActive: true },
    });

    for (const account of accounts) {
      await this.loyaltyService.update(account.id, { isActive: false });
      this.logger.log(`Deactivated loyalty account ${account.id} due to user disable`);
    }
  }

  // Event publishing methods
  async publishPointsAwarded(
    loyaltyAccountId: string,
    userId: string,
    branchId: string,
    points: number,
    orderId: string,
    correlationId: string,
  ): Promise<void> {
    const event = {
      id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      type: 'engagement.points-awarded',
      version: 1,
      data: {
        loyaltyAccountId,
        userId,
        branchId,
        points,
        orderId,
        reason: 'Order completed',
      },
      occurredAt: new Date().toISOString(),
      correlationId,
      branchId,
    };

    await this.transactionalOutbox.save(event);
  }

  async publishReviewSubmitted(
    reviewId: string,
    foodId: string,
    orderId: string,
    userId: string,
    userName: string,
    rating: number,
    branchId: string,
    correlationId: string,
  ): Promise<void> {
    const event = {
      id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      type: 'engagement.review-submitted',
      version: 1,
      data: {
        reviewId,
        foodId,
        orderId,
        userId,
        userName,
        rating,
        branchId,
      },
      occurredAt: new Date().toISOString(),
      correlationId,
      branchId,
    };

    await this.transactionalOutbox.save(event);
  }

  async publishReviewModerated(
    reviewId: string,
    isHidden: boolean,
    moderatorId: string,
    moderatorName: string,
    branchId: string,
    correlationId: string,
    reason?: string,
  ): Promise<void> {
    const event = {
      id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      type: 'engagement.review-moderated',
      version: 1,
      data: {
        reviewId,
        isHidden,
        moderatorId,
        moderatorName,
        branchId,
        reason,
      },
      occurredAt: new Date().toISOString(),
      correlationId,
      branchId,
    };

    await this.transactionalOutbox.save(event);
  }
}