import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { MessagingService } from '@app/messaging/messaging.service.js';
import { MenuService } from '../menu/menu.service.js';
import { EVENT_NAMES } from '@app/contracts/events.js';

/**
 * Stock Event Consumer.
 * Consumes stock.item-out and stock.item-restored events from the inventory service.
 * Updates branch-specific stock-out availability without overwriting manual availability.
 * Uses inbox-based idempotent handling (via RabbitMqConsumer).
 */
@Injectable()
export class StockConsumer implements OnModuleInit {
  private readonly logger = new Logger(StockConsumer.name);

  constructor(
    private readonly messaging: MessagingService,
    private readonly menuService: MenuService,
  ) {}

  async onModuleInit() {
    const exchange = 'catalog.events';

    // Consume stock.item-out
    await this.messaging.subscribe(
      exchange,
      'catalog-stock-item-out',
      EVENT_NAMES.STOCK_ITEM_OUT,
      async (event: any, ctx: any) => {
        this.logger.log(`Processing stock.item-out: ${event.id}`);
        await this.menuService.handleStockItemOut(event.data, event.correlationId);
      },
      'catalog-service',
    );

    // Consume stock.item-restored
    await this.messaging.subscribe(
      exchange,
      'catalog-stock-item-restored',
      EVENT_NAMES.STOCK_ITEM_RESTORED,
      async (event: any, ctx: any) => {
        this.logger.log(`Processing stock.item-restored: ${event.id}`);
        await this.menuService.handleStockItemRestored(event.data, event.correlationId);
      },
      'catalog-service',
    );
  }
}