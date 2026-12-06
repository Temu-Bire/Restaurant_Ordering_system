import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  OrderStatus,
  OrderType,
  PaymentStatus,
  TableStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { OutboxStorage } from '@app/messaging/outbox-storage.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
import { CUSTOMER_CANCELLABLE_STATUSES } from './helpers/order-items.helper.js';
import {
  orderInclude,
  OrderResponse,
  toOrderResponse,
} from './dto/order-response.js';
import { OrderQueryService } from './order-query.service.js';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto.js';
import { HandoverOrderDto } from './dto/handover-order.dto.js';

export interface Actor {
  id: string;
  role: string;
  branchMemberships?: Array<{ branchId: string; role: string }>;
}

export const PERMITTED_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.PENDING]: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
  [OrderStatus.CONFIRMED]: [OrderStatus.PREPARING, OrderStatus.CANCELLED],
  [OrderStatus.PREPARING]: [
    OrderStatus.READY,
    OrderStatus.SERVED,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.READY]: [
    OrderStatus.SERVED,
    OrderStatus.PICKED_UP,
    OrderStatus.OUT_FOR_DELIVERY,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.SERVED]: [OrderStatus.COMPLETED],
  [OrderStatus.PICKED_UP]: [OrderStatus.COMPLETED],
  [OrderStatus.OUT_FOR_DELIVERY]: [OrderStatus.DELIVERED, OrderStatus.CANCELLED],
  [OrderStatus.DELIVERED]: [OrderStatus.COMPLETED],
  [OrderStatus.COMPLETED]: [],
  [OrderStatus.CANCELLED]: [],
};

@Injectable()
export class OrderLifecycleService {
  private readonly logger = new Logger(OrderLifecycleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly orderQuery: OrderQueryService,
    private readonly outbox: OutboxStorage,
    @Optional() private readonly notifications?: any,
  ) {}

  async updateStatus(
    id: string,
    dto: UpdateOrderStatusDto,
    actor: Actor,
  ): Promise<OrderResponse> {
    const order = await this.orderQuery.findRecord(id, actor);
    return this.changeStatus(order.id, dto.status, actor, order);
  }

  async handover(
    id: string,
    actor: Actor,
    dto: HandoverOrderDto,
  ): Promise<OrderResponse> {
    const order = await this.orderQuery.findRecord(id, actor);

    let nextStatus: OrderStatus;
    if (order.type === OrderType.DINE_IN) {
      if (order.status !== OrderStatus.READY && order.status !== OrderStatus.PREPARING) {
        throw new BadRequestException('Order must be ready or preparing to confirm serving');
      }
      nextStatus = OrderStatus.SERVED;
    } else if (order.type === OrderType.TAKEAWAY) {
      if (order.status !== OrderStatus.READY) {
        throw new BadRequestException('Order must be ready before customer pickup');
      }
      nextStatus = OrderStatus.PICKED_UP;
    } else {
      if (order.status === OrderStatus.READY) {
        nextStatus = OrderStatus.OUT_FOR_DELIVERY;
      } else if (order.status === OrderStatus.OUT_FOR_DELIVERY) {
        nextStatus = OrderStatus.DELIVERED;
      } else {
        throw new BadRequestException('Order must be ready or out for delivery to confirm handover');
      }
    }

    return this.changeStatus(order.id, nextStatus, actor, order, {
      handoverStaffId: actor.id,
      handoverAt: new Date(),
      handoverNotes: dto.notes?.trim() ?? null,
    });
  }

  async cancel(id: string, customerId: string): Promise<OrderResponse> {
    const order = await this.orderQuery.findRecordForCustomer(id, customerId);
    if (!CUSTOMER_CANCELLABLE_STATUSES.includes(order.status)) {
      throw new BadRequestException('This order can no longer be cancelled');
    }
    return this.changeStatus(order.id, OrderStatus.CANCELLED, {
      id: customerId,
      role: 'CUSTOMER',
    }, order);
  }

  async changeStatus(
    id: string,
    targetStatus: OrderStatus,
    actor: Actor,
    current?: any,
    extraData?: Record<string, any>,
  ): Promise<OrderResponse> {
    const order = current ?? (await this.orderQuery.findRecord(id, actor));

    if (order.status === targetStatus) {
      const refreshed = await this.prisma.order.findUnique({
        where: { id },
        include: orderInclude,
      });
      return toOrderResponse(refreshed!);
    }

    const allowed = PERMITTED_STATUS_TRANSITIONS[order.status] ?? [];
    if (!allowed.includes(targetStatus)) {
      throw new BadRequestException(
        `Cannot transition order status from ${order.status} to ${targetStatus}`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const latest = await tx.order.findUnique({ where: { id }, include: orderInclude });
      if (!latest) throw new NotFoundException('Order not found');
      if (latest.status === targetStatus) {
        return toOrderResponse(latest);
      }
      const allowedNow = PERMITTED_STATUS_TRANSITIONS[latest.status] ?? [];
      if (!allowedNow.includes(targetStatus)) {
        throw new BadRequestException(
          `Cannot transition order status from ${latest.status} to ${targetStatus}`,
        );
      }

      const data: Record<string, any> = { status: targetStatus };

      if (targetStatus === OrderStatus.CANCELLED) {
        if (latest.tableId) {
          await tx.restaurantTable.update({
            where: { id: latest.tableId },
            data: {
              status: TableStatus.AVAILABLE,
              heldUntil: null,
              activeOrderId: null,
            },
          });
        }
      }

      if (extraData) {
        Object.assign(data, extraData);
      }

      const txUpdated = await tx.order.update({
        where: { id },
        data,
        include: orderInclude,
      });

      if (targetStatus === OrderStatus.CONFIRMED) {
        await this.outbox.save(
          {
            type: EVENT_NAMES.ORDER_CONFIRMED,
            version: 1,
            data: {
              orderId: txUpdated.id,
              orderNumber: txUpdated.number,
              customerId: txUpdated.customerId ?? '',
              branchId: txUpdated.branchId,
              confirmedAt: new Date().toISOString(),
              items: txUpdated.items.map((item: any) => ({
                orderItemId: item.id,
                foodId: item.foodId,
                name: item.name,
                unitPrice: item.unitPrice.toString(),
                quantity: item.quantity,
              })),
            },
            occurredAt: new Date().toISOString(),
            correlationId: (extraData?.correlationId as string) ?? '',
            branchId: txUpdated.branchId,
          },
          tx,
        );
        await this.outbox.save(
          {
            type: EVENT_NAMES.PAYMENT_REQUESTED,
            version: 1,
            data: {
              orderId: txUpdated.id,
              orderNumber: txUpdated.number,
              customerId: txUpdated.customerId ?? '',
              customerName: txUpdated.customerName,
              amount: txUpdated.total.toString(),
              currency: 'ETB',
              method: 'MOBILE',
              branchId: txUpdated.branchId,
              requestedAt: new Date().toISOString(),
            },
            occurredAt: new Date().toISOString(),
            correlationId: (extraData?.correlationId as string) ?? '',
            branchId: txUpdated.branchId,
          },
          tx,
        );
      }

      if (targetStatus === OrderStatus.CANCELLED) {
        await this.outbox.save(
          {
            type: EVENT_NAMES.ORDER_CANCELLED,
            version: 1,
            data: {
              orderId: txUpdated.id,
              orderNumber: txUpdated.number,
              customerId: txUpdated.customerId ?? '',
              branchId: txUpdated.branchId,
              cancelledAt: new Date().toISOString(),
            },
            occurredAt: new Date().toISOString(),
            correlationId: (extraData?.correlationId as string) ?? '',
            branchId: txUpdated.branchId,
          },
          tx,
        );
      }

      if (targetStatus === OrderStatus.COMPLETED) {
        await this.outbox.save(
          {
            type: EVENT_NAMES.ORDER_COMPLETED,
            version: 1,
            data: {
              orderId: txUpdated.id,
              orderNumber: txUpdated.number,
              customerId: txUpdated.customerId ?? '',
              branchId: txUpdated.branchId,
              completedAt: new Date().toISOString(),
              total: txUpdated.total.toString(),
            },
            occurredAt: new Date().toISOString(),
            correlationId: (extraData?.correlationId as string) ?? '',
            branchId: txUpdated.branchId,
          },
          tx,
        );
      }

      return toOrderResponse(txUpdated);
    });

    return updated;
  }
}