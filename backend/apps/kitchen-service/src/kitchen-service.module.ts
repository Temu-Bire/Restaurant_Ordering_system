import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from '@app/common/auth/jwt-auth.guard.js';
import { RolesGuard } from '@app/common/auth/roles.guard.js';
import { CommonModule } from '@app/common/common.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { OutboxModule } from './outbox/outbox.module.js';
import { InboxModule } from './inbox/inbox.module.js';
import { MessagingModule } from '@app/messaging/messaging.module.js';
import { resolveKitchenEventsExchange } from '@app/messaging/exchanges.js';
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
    MessagingModule.forRoot(resolveKitchenEventsExchange()),
    StationsModule,
    TicketsModule,
    EventsModule,
    GatewayModule,
  ],
  controllers: [KitchenServiceController],
  providers: [
    KitchenServiceService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class KitchenServiceModule {}