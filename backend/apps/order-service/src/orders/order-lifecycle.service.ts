import {
  BadRequestException,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { OrderStatus, OrderType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { CatalogClient } from '../clients/catalog-client.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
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
  globalRole?: string;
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
    private readonly outbox: TransactionalOutbox,
    private readonly catalog: CatalogClient,
    @Optional() private readonly notifications?: any,
  ) {}

  async updateStatus(
    id: string,
    dto: UpdateOrderStatusDto,
    actor: Actor,
    authorization?: string,
  ): Promise<OrderResponse> {
    const order = await this.orderQuery.findRecord(id, actor);
    return this.changeStatus(order.id, dto.status, actor, order, undefined, authorization);
  }

  async handover(
    id: string,
    actor: Actor,
    dto: HandoverOrderDto,
    authorization?: string,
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
    }, authorization);
  }

  async cancel(id: string, customerId: string, authorization?: string): Promise<OrderResponse> {
    const order = await this.orderQuery.findRecordForCustomer(id, customerId);
    if (!CUSTOMER_CANCELLABLE_STATUSES.includes(order.status)) {
      throw new BadRequestException('This order can no longer be cancelled');
    }
    return this.changeStatus(order.id, OrderStatus.CANCELLED, {
      id: customerId,
      role: 'CUSTOMER',
    }, order, undefined, authorization);
  }

  async assignTable(
    id: string,
    tableId: string,
    actor: Actor,
    tableLabel?: string,
  ): Promise<OrderResponse> {
    const order = await this.orderQuery.findRecord(id, actor);
    if (order.type !== OrderType.DINE_IN) {
      throw new BadRequestException('Tables can only be assigned to dine-in orders');
    }

    const updated = await this.prisma.order.update({
      where: { id: order.id },
      data: {
        tableId,
        tableLabel: tableLabel ?? tableId,
      },
      include: orderInclude,
    });

    return toOrderResponse(updated);
  }

  async cleanupExpiredHolds(): Promise<{ releasedTables: number }> {
    return { releasedTables: 0 };
  }

  async changeStatus(
    id: string,
    targetStatus: OrderStatus,
    actor: Actor,
    current?: any,
    extraData?: Record<string, any>,
    authorization?: string,
  ): Promise<OrderResponse> {
    const order = current ?? (await this.orderQuery.findRecord(id, actor));
    const resolvedId = order.id;

    if (order.status === targetStatus) {
      const refreshed = await this.prisma.order.findUnique({
        where: { id: resolvedId },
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

    let cancelledItems: { foodId: string; quantity: number }[] = [];

    const updated = await this.prisma.$transaction(async (tx) => {
      const latest = await tx.order.findUnique({ where: { id: resolvedId }, include: orderInclude });
      if (!latest) {
        throw new BadRequestException('Order not found');
      }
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

      if (extraData) {
        Object.assign(data, extraData);
      }

      const txUpdated = await tx.order.update({
        where: { id: resolvedId },
        data,
        include: orderInclude,
      });

      if (targetStatus === OrderStatus.CANCELLED) {
        cancelledItems = txUpdated.items.map((item: any) => ({
          foodId: item.foodId,
          quantity: item.quantity,
        }));
      }

      if (targetStatus === OrderStatus.CONFIRMED) {
        await this.outbox.save(
          {
            type: EVENT_NAMES.ORDER_CONFIRMED,
            version: 1,
            data: {
              orderId: txUpdated.id,
              orderNumber: txUpdated.number,
              customerId: txUpdated.customerId ?? '',
              branchId: '',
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
            branchId: null,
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
              branchId: '',
              requestedAt: new Date().toISOString(),
            },
            occurredAt: new Date().toISOString(),
            correlationId: (extraData?.correlationId as string) ?? '',
            branchId: null,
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
              branchId: '',
              cancelledAt: new Date().toISOString(),
            },
            occurredAt: new Date().toISOString(),
            correlationId: (extraData?.correlationId as string) ?? '',
            branchId: null,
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
              branchId: '',
              completedAt: new Date().toISOString(),
              total: txUpdated.total.toString(),
            },
            occurredAt: new Date().toISOString(),
            correlationId: (extraData?.correlationId as string) ?? '',
            branchId: null,
          },
          tx,
        );
      }

      return toOrderResponse(txUpdated);
    });

    if (targetStatus === OrderStatus.CANCELLED && cancelledItems.length > 0) {
      for (const item of cancelledItems) {
        await this.catalog.releaseQuantity(item.foodId, item.quantity, authorization);
      }
    }

    return updated;
  }
}
