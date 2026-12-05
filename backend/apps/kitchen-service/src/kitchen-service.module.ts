import { Module } from '@nestjs/common';
import { KitchenServiceController } from './kitchen-service.controller.js';
import { KitchenServiceService } from './kitchen-service.service.js';
import { TicketsModule } from './tickets/tickets.module.js';
import { StationsModule } from './stations/stations.module.js';

@Module({
  imports: [TicketsModule, StationsModule],
  controllers: [KitchenServiceController],
  providers: [KitchenServiceService],
})
export class KitchenServiceModule {}
