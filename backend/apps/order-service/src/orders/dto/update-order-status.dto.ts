import { Transform } from 'class-transformer';
import { IsEnum } from 'class-validator';
import { OrderStatus } from '@prisma/client-order';

export class UpdateOrderStatusDto {
  @Transform(({ value }) => {
    if (typeof value === 'string') {
      const normalized = value
        .trim()
        .toLowerCase()
        .replace(/_/g, '-')
        .replace(/-/g, '_');
      const mapped: Record<string, OrderStatus> = {
        pending: OrderStatus.PENDING,
        confirmed: OrderStatus.CONFIRMED,
        preparing: OrderStatus.PREPARING,
        ready: OrderStatus.READY,
        served: OrderStatus.SERVED,
        picked_up: OrderStatus.PICKED_UP,
        'picked-up': OrderStatus.PICKED_UP,
        out_for_delivery: OrderStatus.OUT_FOR_DELIVERY,
        'out-for-delivery': OrderStatus.OUT_FOR_DELIVERY,
        delivered: OrderStatus.DELIVERED,
        completed: OrderStatus.COMPLETED,
        cancelled: OrderStatus.CANCELLED,
      };
      return mapped[normalized] ?? value;
    }
    return value;
  })
  @IsEnum(OrderStatus)
  status: OrderStatus;
}
