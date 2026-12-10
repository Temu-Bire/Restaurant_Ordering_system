import { Injectable, Logger, OnModuleInit, Inject } from '@nestjs/common';
import { MessagingService } from '@app/messaging/messaging.service.js';
import { StockService } from '../stock/stock.service.js';
import { OUTBOX_STORAGE, type OutboxStorage } from '@app/messaging/outbox-storage.js';
import { EVENT_NAMES, DomainEvent } from '@app/contracts/events.js';

@Injectable()
export class OrderEventConsumer implements OnModuleInit {
  private readonly logger = new Logger(OrderEventConsumer.name);

  constructor(
    private readonly messaging: MessagingService,
    private readonly stockService: StockService,
    @Inject(OUTBOX_STORAGE) private readonly outbox: OutboxStorage,
  ) {}

  async onModuleInit(): Promise<void> {
    const exchange = 'inventory.events';

    await this.messaging.subscribe(
      exchange,
      'inventory-order-placed',
      EVENT_NAMES.ORDER_PLACED,
      async (event: any) => {
        this.logger.log(`Processing order.placed: ${event.id}`);
        await this.handleOrderPlaced(event.data, event.correlationId, event.branchId);
      },
      'inventory-service',
    );
  }

  private async handleOrderPlaced(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    const { orderId, items } = data;

    const requirements = items.map((item: any) => ({
      ingredientId: item.foodId,
      ingredientName: item.name,
      quantity: item.quantity,
      unit: 'unit',
    }));

    try {
      await this.stockService.reserveStock({
        orderId,
        branchId: branchId ?? '',
        items: requirements,
      });

      await this.publishStockReserved(orderId, branchId ?? '', correlationId);
    } catch (error) {
      this.logger.error(`Failed to reserve stock for order ${orderId}: ${error.message}`);
      await this.publishStockRejected(orderId, branchId ?? '', correlationId, [
        { ingredientId: 'unknown', ingredientName: 'unknown', reason: error.message },
      ]);
    }
  }

  private async publishStockReserved(
    orderId: string,
    branchId: string,
    correlationId: string,
  ): Promise<void> {
    const event: DomainEvent = {
      id: crypto.randomUUID(),
      type: EVENT_NAMES.STOCK_RESERVED,
      version: 1,
      occurredAt: new Date().toISOString(),
      correlationId,
      branchId,
      data: {
        reservationId: orderId,
        orderId,
        branchId,
        reservedAt: new Date().toISOString(),
      },
    };

    await this.outbox.save(event);
  }

  private async publishStockRejected(
    orderId: string,
    branchId: string,
    correlationId: string,
    failures: Array<{ ingredientId: string; ingredientName: string; reason: string }>,
  ): Promise<void> {
    const event: DomainEvent = {
      id: crypto.randomUUID(),
      type: EVENT_NAMES.STOCK_REJECTED,
      version: 1,
      occurredAt: new Date().toISOString(),
      correlationId,
      branchId,
      data: {
        reservationId: orderId,
        orderId,
        branchId,
        reason: failures.map((f) => `${f.ingredientName}: ${f.reason}`).join('; '),
        rejectedAt: new Date().toISOString(),
      },
    };

    await this.outbox.save(event);
  }
}