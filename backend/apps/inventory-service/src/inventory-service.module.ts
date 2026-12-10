import { Module, OnModuleInit, Logger } from '@nestjs/common';
import { InventoryServiceController } from './inventory-service.controller.js';
import { InventoryServiceService } from './inventory-service.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { InboxModule } from './inbox/inbox.module.js';
import { OutboxModule } from './outbox/outbox.module.js';
import { IngredientsModule } from './ingredients/ingredients.module.js';
import { StockModule } from './stock/stock.module.js';
import { RecipesModule } from './recipes/recipes.module.js';
import { SuppliersModule } from './suppliers/suppliers.module.js';
import { PurchaseOrdersModule } from './purchase-orders/purchase-orders.module.js';
import { TransfersModule } from './transfers/transfers.module.js';
import { LowStockModule } from './low-stock/low-stock.module.js';
import { EventsModule } from './events/events.module.js';
import { CommonModule } from '@app/common/common.module.js';

@Module({
  imports: [
    CommonModule,
    PrismaModule,
    InboxModule,
    OutboxModule,
    IngredientsModule,
    StockModule,
    RecipesModule,
    SuppliersModule,
    PurchaseOrdersModule,
    TransfersModule,
    LowStockModule,
    EventsModule,
  ],
  controllers: [InventoryServiceController],
  providers: [InventoryServiceService],
})
export class InventoryServiceModule implements OnModuleInit {
  private readonly logger = new Logger(InventoryServiceModule.name);

  async onModuleInit() {
    this.logger.log('Inventory Service module initialized');
  }
}
