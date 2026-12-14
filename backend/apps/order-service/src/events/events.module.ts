import { Module } from '@nestjs/common';
import { OrderEventConsumer } from './order-event.consumer.js';
import { OrdersModule } from '../orders/orders.module.js';

@Module({
  imports: [OrdersModule],
  providers: [OrderEventConsumer],
})
export class EventsModule {}
