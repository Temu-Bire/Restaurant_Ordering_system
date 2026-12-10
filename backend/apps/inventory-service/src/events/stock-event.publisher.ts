import { Injectable, Logger } from '@nestjs/common';
import { InventoryOutboxStorage } from '../outbox/outbox-storage.js';
import { EVENT_NAMES, DomainEvent } from '@app/contracts/events.js';

@Injectable()
export class StockEventPublisher {
  private readonly logger = new Logger(StockEventPublisher.name);

  constructor(private readonly outbox: InventoryOutboxStorage) {}

  async publishStockLow(
    ingredientId: string,
    ingredientName: string,
    branchId: string,
    currentStock: number,
    minimumStock: number,
    correlationId: string,
  ): Promise<void> {
    const event: DomainEvent = {
      id: crypto.randomUUID(),
      type: EVENT_NAMES.STOCK_LOW,
      version: 1,
      occurredAt: new Date().toISOString(),
      correlationId,
      branchId,
      data: {
        ingredientId,
        ingredientName,
        currentStock,
        minimumStock,
      },
    };

    await this.outbox.save(event);
    this.logger.log(`Published stock.low for ${ingredientName} at branch ${branchId}`);
  }

  async publishStockOut(
    ingredientId: string,
    ingredientName: string,
    branchId: string,
    correlationId: string,
  ): Promise<void> {
    const event: DomainEvent = {
      id: crypto.randomUUID(),
      type: EVENT_NAMES.STOCK_ITEM_OUT,
      version: 1,
      occurredAt: new Date().toISOString(),
      correlationId,
      branchId,
      data: {
        ingredientId,
        ingredientName,
      },
    };

    await this.outbox.save(event);
    this.logger.log(`Published stock.item.out for ${ingredientName} at branch ${branchId}`);
  }

  async publishStockRestored(
    ingredientId: string,
    ingredientName: string,
    branchId: string,
    currentStock: number,
    correlationId: string,
  ): Promise<void> {
    const event: DomainEvent = {
      id: crypto.randomUUID(),
      type: EVENT_NAMES.STOCK_ITEM_RESTORED,
      version: 1,
      occurredAt: new Date().toISOString(),
      correlationId,
      branchId,
      data: {
        ingredientId,
        ingredientName,
        currentStock,
      },
    };

    await this.outbox.save(event);
    this.logger.log(`Published stock.item.restored for ${ingredientName} at branch ${branchId}`);
  }
}