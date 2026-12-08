import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { OutboxModule } from '../outbox/outbox.module.js';
import { TablesModule } from '../tables/tables.module.js';
import { DeliveryModule } from '../delivery/delivery.module.js';
import { CatalogClient } from '../clients/catalog-client.js';
import { IdentityClient } from '../clients/identity-client.js';
import { OrderCheckoutService } from './order-checkout.service.js';
import { OrderLifecycleService } from './order-lifecycle.service.js';
import { OrderQueryService } from './order-query.service.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';

@Module({
  imports: [PrismaModule, OutboxModule, TablesModule, DeliveryModule],
  controllers: [OrdersController],
  providers: [
    OrdersService,
    OrderCheckoutService,
    OrderLifecycleService,
    OrderQueryService,
    CatalogClient,
    IdentityClient,
  ],
  exports: [OrderCheckoutService, OrderLifecycleService, OrderQueryService],
})
export class OrdersModule {}
