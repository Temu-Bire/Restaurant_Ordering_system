import { Module, OnModuleInit, Logger } from '@nestjs/common';
import { OrderConfigModule } from './config/config.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { OutboxModule } from './outbox/outbox.module.js';
import { InboxModule } from './inbox/inbox.module.js';
import { MessagingModule } from './messaging/messaging.module.js';
import { AuthModule } from './auth/auth.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { EventsModule } from './events/events.module.js';
import { OrderServiceController } from './order-service.controller.js';
import { OrderServiceService } from './order-service.service.js';
import { HealthController } from './health/health.controller.js';

@Module({
  imports: [
    OrderConfigModule,
    PrismaModule,
    OutboxModule,
    InboxModule,
    MessagingModule,
    AuthModule,
    OrdersModule,
    EventsModule,
  ],
  controllers: [OrderServiceController, HealthController],
  providers: [OrderServiceService],
})
export class OrderServiceModule implements OnModuleInit {
  private readonly logger = new Logger(OrderServiceModule.name);

  async onModuleInit() {
    this.logger.log('Order Service initialized');
  }
}
