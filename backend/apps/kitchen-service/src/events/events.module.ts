import { Module } from '@nestjs/common';
import { KitchenEventConsumer } from './kitchen-event.consumer.js';
import { TicketsModule } from '../tickets/tickets.module.js';
import { StationsModule } from '../stations/stations.module.js';
import { MessagingModule } from '@app/messaging/messaging.module.js';

@Module({
  imports: [TicketsModule, StationsModule, MessagingModule],
  providers: [KitchenEventConsumer],
})
export class EventsModule {}