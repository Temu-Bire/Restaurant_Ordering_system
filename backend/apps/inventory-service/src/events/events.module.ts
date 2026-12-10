import { Module } from '@nestjs/common';
import { InventoryOutboxStorage } from '../outbox/outbox-storage.js';
import { StockEventPublisher } from './stock-event.publisher.js';
import { OrderEventConsumer } from './order-event.consumer.js';
import { MessagingModule } from '@app/messaging/messaging.module.js';
import { StockModule } from '../stock/stock.module.js';

@Module({
  imports: [MessagingModule, StockModule],
  providers: [
    InventoryOutboxStorage,
    StockEventPublisher,
    OrderEventConsumer,
  ],
  exports: [StockEventPublisher, OrderEventConsumer],
})
export class EventsModule {}