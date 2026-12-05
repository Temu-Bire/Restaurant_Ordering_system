import { Module } from '@nestjs/common';
import { OrderServiceController } from './order-service.controller.js';
import { OrderServiceService } from './order-service.service.js';
import { OrdersModule } from './orders/orders.module.js';
import { TablesModule } from './tables/tables.module.js';
import { ReservationsModule } from './reservations/reservations.module.js';
import { DeliveryModule } from './delivery/delivery.module.js';

@Module({
  imports: [OrdersModule, TablesModule, ReservationsModule, DeliveryModule],
  controllers: [OrderServiceController],
  providers: [OrderServiceService],
})
export class OrderServiceModule {}
