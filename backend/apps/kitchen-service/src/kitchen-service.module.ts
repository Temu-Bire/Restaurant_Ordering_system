import { Module } from '@nestjs/common';
import { CommonModule } from '@app/common/common.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { OutboxModule } from './outbox/outbox.module.js';
import { InboxModule } from './inbox/inbox.module.js';
import { MessagingModule } from '@app/messaging/messaging.module.js';
import { StationsModule } from './stations/stations.module.js';
import { TicketsModule } from './tickets/tickets.module.js';
import { EventsModule } from './events/events.module.js';
import { GatewayModule } from './gateways/gateway.module.js';
import { KitchenServiceController } from './kitchen-service.controller.js';
import { KitchenServiceService } from './kitchen-service.service.js';

@Module({
  imports: [
    CommonModule,
    PrismaModule,
    OutboxModule,
    InboxModule,
    MessagingModule,
    StationsModule,
    TicketsModule,
    EventsModule,
    GatewayModule,
  ],
  controllers: [KitchenServiceController],
  providers: [KitchenServiceService],
})
export class KitchenServiceModule {}