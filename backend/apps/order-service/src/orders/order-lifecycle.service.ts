import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { OrderStatus, OrderType, OrderItemStatus } from '@prisma/client-order';
import { PrismaService } from '../prisma/prisma.service.js';import { CatalogClient } from '../clients/catalog-client.js';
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
  [OrderStatus.CONFIRMED]: [
    OrderStatus.PREPARING,
    OrderStatus.READY,
    OrderStatus.CANCELLED,
  ],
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

/**
 * Per-role transition matrix (spec FR-32 / §4.4: every status change is
 * allowed only for the correct role or service). ADMIN is deliberately
 * absent: admins oversee orders read-only and never perform waiter/chef
 * order work. SYSTEM actors are internal event appliers (payment results,
 * kitchen-ready, hold cleanup).
 */
export const ROLE_STATUS_TRANSITIONS: Record<OrderStatus, string[]> = {
  [OrderStatus.PENDING]: [],
  [OrderStatus.CONFIRMED]: ['WAITER', 'SYSTEM'],
  [OrderStatus.PREPARING]: ['CHEF', 'SYSTEM'],
  [OrderStatus.READY]: ['CHEF', 'SYSTEM'],
  [OrderStatus.SERVED]: ['WAITER'],
  [OrderStatus.PICKED_UP]: ['WAITER'],
  [OrderStatus.OUT_FOR_DELIVERY]: ['WAITER'],
  [OrderStatus.DELIVERED]: ['WAITER'],
  [OrderStatus.COMPLETED]: ['WAITER'],
  [OrderStatus.CANCELLED]: ['WAITER', 'CUSTOMER', 'SYSTEM'],
};

export function assertRoleCanTransition(actorRole: string, target: OrderStatus): void {
  const allowed = ROLE_STATUS_TRANSITIONS[target] ?? [];
  if (!allowed.includes(actorRole)) {
    throw new ForbiddenException(
      `Role ${actorRole} is not allowed to move an order to ${target}`,
    );
  }
}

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

  async cancelByStaff(id: string, actor: Actor, authorization?: string): Promise<OrderResponse> {
    const order = await this.orderQuery.findRecord(id, actor);
    if (order.status === OrderStatus.COMPLETED || order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException('This order can no longer be cancelled');
    }
    return this.changeStatus(order.id, OrderStatus.CANCELLED, actor, order, undefined, authorization);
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

    return this.orderQuery.withHandoverStaffName(toOrderResponse(updated));
  }

  async cleanupExpiredHolds(): Promise<{ releasedTables: number }> {
    const now = new Date();
    // Idempotent: only orders that are still PENDING and whose hold has
    // expired are considered.
    const expiredOrders = await this.prisma.order.findMany({
      where: { status: OrderStatus.PENDING, heldUntil: { lt: now } },
      orderBy: { createdAt: 'asc' },
    });
    let releasedTables = 0;
    for (const order of expiredOrders) {
      if (order.tableId) {
        // Release the table only if no other live order owns it.
        try {
          const table: any = await this.catalog.getTable(order.tableId);
          if (table.activeOrderId && table.activeOrderId !== order.id) {
            continue;
          }
        } catch {
          // Table lookup failed; do not release the table.
          continue;
        }
        releasedTables++;
      }
      // Cancel the stale order; this also releases its reserved quantities.
      try {
        await this.changeStatus(
          order.id,
          OrderStatus.CANCELLED,
          { id: order.customerId ?? 'system', role: 'WAITER' },
          order,
        );
      } catch {
        // Already cancelled concurrently; the cleanup stays idempotent.
      }
    }
    return { releasedTables };
  }

  /**
   * Apply a successful payment to the order.
   *
   * Payment Service is the source of truth for the payment record; this method
   * mirrors the result locally and (when the order is still PENDING) confirms
   * it, which in turn emits `order.confirmed` so Kitchen can create a ticket.
   * Idempotent: replaying the same event is a no-op.
   */
  async applyPaymentSuccess(
    orderId: string,
    paymentId?: string,
    correlationId = '',
  ): Promise<void> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order) {
      this.logger.warn(`payment.succeeded for unknown order ${orderId}`);
      return;
    }
    if (order.paymentStatus === 'PAID' && order.paymentId === (paymentId ?? order.paymentId)) {
      return;
    }

    const shouldConfirm = order.status === OrderStatus.PENDING;

    // Deduct ready-to-serve stock at order confirmation (not at creation), so
    // stock is only tied up once payment has succeeded. The catalog guard
    // prevents overselling between concurrent confirmations, and the
    // stockDeducted flag plus idempotent deduction prevent double deduction on
    // retries. Prepared items were reserved at order creation and stay reserved.
    if (!order.stockDeducted) {
      const readyToServeItems = (order.items ?? []).filter(
        (item) => item.fulfillmentType === 'READY_TO_SERVE',
      );
      for (const item of readyToServeItems) {
        await this.catalog.deductStock(
          item.foodId,
          item.quantity,
          order.id,
          `Order ${order.number} confirmation`,
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id: orderId },
        data: {
          paymentStatus: 'PAID',
          stockDeducted: true,
          ...(paymentId ? { paymentId } : {}),
          ...(shouldConfirm ? { status: OrderStatus.CONFIRMED, heldUntil: null } : {}),
        },
        include: orderInclude,
      });

      if (shouldConfirm) {
        await this.outbox.save(
          {
            type: EVENT_NAMES.ORDER_STATUS_CHANGED,
            version: 1,
            data: {
              orderId: updated.id,
              orderNumber: updated.number,
              customerId: updated.customerId ?? '',
              previousStatus: order.status,
              status: OrderStatus.CONFIRMED,
              type: updated.type,
              changedAt: new Date().toISOString(),
            },
            occurredAt: new Date().toISOString(),
            correlationId,
          },
          tx,
        );
        await this.outbox.save(
          {
            type: EVENT_NAMES.ORDER_CONFIRMED,
            version: 1,
            data: {
              orderId: updated.id,
              orderNumber: updated.number,
              customerId: updated.customerId ?? '',
              confirmedAt: new Date().toISOString(),
              tableId: updated.tableId ?? undefined,
              tableLabel: updated.tableLabel ?? undefined,
              type: updated.type,
              prepTimeMinutes: updated.prepTimeMinutes ?? undefined,
              items: updated.items.map((item: any) => ({
                orderItemId: item.id,
                foodId: item.foodId,
                name: item.name,
                unitPrice: item.unitPrice.toString(),
                quantity: item.quantity,
                fulfillmentType: item.fulfillmentType,
              })),
            },
            occurredAt: new Date().toISOString(),
            correlationId,
          },
          tx,
        );
      }
    });

    if (shouldConfirm && order.type === OrderType.DINE_IN && order.tableId) {
      await this.catalog.setTableOccupancy(order.tableId, order.id, true);
    }

    this.logger.log(
      `Order ${order.number} marked PAID${shouldConfirm ? ' and CONFIRMED' : ''}`,
    );
  }

  /**
   * Apply a failed/expired payment. A still-PENDING order is cancelled and its
   * reserved menu quantities are released; a confirmed order keeps its status
   * but records the failed payment. Idempotent.
   */
  async applyPaymentFailure(
    orderId: string,
    reason = 'PAYMENT_FAILED',
    correlationId = '',
  ): Promise<void> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) {
      this.logger.warn(`payment.failed for unknown order ${orderId}`);
      return;
    }
    if (order.paymentStatus === 'PAID') {
      // Never downgrade a paid order because of a late/duplicate failure event.
      return;
    }

    if (order.status === OrderStatus.PENDING) {
      await this.changeStatus(
        order.id,
        OrderStatus.CANCELLED,
        { id: 'system', role: 'SYSTEM' },
        order,
        { paymentStatus: 'FAILED', correlationId },
        undefined,
      );
      this.logger.log(`Order ${order.number} cancelled after failed payment (${reason})`);
      return;
    }

    await this.prisma.order.update({
      where: { id: orderId },
      data: { paymentStatus: 'FAILED' },
    });
  }

  /**
   * Reflect a kitchen "preparation updated" event on the order. Idempotent.
   */
  async applyKitchenPreparing(orderId: string, correlationId = ''): Promise<void> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) {
      this.logger.warn(`kitchen.preparation-updated for unknown order ${orderId}`);
      return;
    }
    if (order.status !== OrderStatus.CONFIRMED) {
      return;
    }
    await this.changeStatus(
      order.id,
      OrderStatus.PREPARING,
      { id: 'system', role: 'SYSTEM' },
      order,
      { correlationId },
      undefined,
    );
    this.logger.log(`Order ${order.number} marked PREPARING from kitchen event`);
  }

  /**
   * Reflect a kitchen "ticket ready" event on the order. Idempotent.
   */
  async applyKitchenReady(orderId: string, correlationId = ''): Promise<void> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) {
      this.logger.warn(`kitchen.ticket-ready for unknown order ${orderId}`);
      return;
    }
    if (order.status === OrderStatus.READY || order.status === OrderStatus.SERVED ||
        order.status === OrderStatus.PICKED_UP || order.status === OrderStatus.OUT_FOR_DELIVERY ||
        order.status === OrderStatus.DELIVERED || order.status === OrderStatus.COMPLETED) {
      return;
    }
    if (order.status !== OrderStatus.CONFIRMED && order.status !== OrderStatus.PREPARING) {
      return;
    }
    await this.changeStatus(
      order.id,
      OrderStatus.READY,
      { id: 'system', role: 'SYSTEM' },
      order,
      { correlationId },
      undefined,
    );
    this.logger.log(`Order ${order.number} marked READY from kitchen event`);
  }

  /**
   * Waiter marks a single order item as SERVED. Idempotent: re-serving an
   * already-SERVED item is a no-op. When every item on the order is SERVED,
   * the order is completed.
   */
  async serveItem(
    orderId: string,
    itemId: string,
    actor: Actor,
    correlationId = '',
  ): Promise<void> {
    if (actor.role !== 'WAITER') {
      throw new ForbiddenException('Only waiters can mark items as served');
    }

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const item = order.items.find((i) => i.id === itemId);
    if (!item) {
      throw new NotFoundException('Order item not found');
    }
    if (item.status === OrderItemStatus.SERVED) {
      return; // idempotent
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.orderItem.update({
        where: { id: itemId },
        data: { status: OrderItemStatus.SERVED },
      });

      await this.outbox.save(
        {
          type: EVENT_NAMES.ORDER_ITEM_SERVED,
          version: 1,
          data: {
            orderId,
            orderNumber: order.number,
            orderItemId: itemId,
            foodId: item.foodId,
            name: item.name,
            quantity: item.quantity,
            fulfillmentType: item.fulfillmentType,
            servedBy: actor.id,
            servedAt: new Date().toISOString(),
          },
          occurredAt: new Date().toISOString(),
          correlationId,
        },
        tx,
      );
    });

    // When every item is served, complete the order.
    const refreshed = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (
      refreshed &&
      refreshed.items.length > 0 &&
      refreshed.items.every((i) => i.status === OrderItemStatus.SERVED)
    ) {
      await this.completeOrder(refreshed, actor, correlationId);
    }
  }

  /**
   * Drive an order whose items are all served through the remaining lifecycle
   * steps to COMPLETED. SYSTEM performs the CONFIRMED->READY step (no kitchen
   * ticket exists for ready-to-serve-only orders); the waiter performs the
   * SERVED->COMPLETED step.
   */
  private async completeOrder(
    order: any,
    actor: Actor,
    correlationId = '',
  ): Promise<void> {
    if (
      order.status === OrderStatus.COMPLETED ||
      order.status === OrderStatus.CANCELLED
    ) {
      return;
    }

    const systemActor: Actor = { id: 'system', role: 'SYSTEM' };
    let current: any = order;

    // Ready-to-serve-only orders are CONFIRMED after payment; move them to
    // READY (all items already ready) via SYSTEM, which is allowed for READY.
    if (current.status === OrderStatus.CONFIRMED) {
      current = (await this.changeStatus(
        current.id,
        OrderStatus.READY,
        systemActor,
        current,
        { correlationId },
        undefined,
      )) as any;
    }

    // READY -> SERVED (waiter)
    if (current.status === OrderStatus.READY) {
      current = (await this.changeStatus(
        current.id,
        OrderStatus.SERVED,
        actor,
        current,
        { correlationId },
        undefined,
      )) as any;
    }

    // SERVED -> COMPLETED (waiter)
    if (current.status === OrderStatus.SERVED) {
      await this.changeStatus(
        current.id,
        OrderStatus.COMPLETED,
        actor,
        current,
        { correlationId },
        undefined,
      );
    }
    this.logger.log(`Order ${order.number} completed after all items served`);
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

    const allowed = (PERMITTED_STATUS_TRANSITIONS as any)[order.status] ?? [];
    if (!allowed.includes(targetStatus)) {
      throw new BadRequestException(
        `Cannot transition order status from ${order.status} to ${targetStatus}`,
      );
    }
    assertRoleCanTransition(actor.role, targetStatus);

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
        // `correlationId` is event metadata used below when writing to the
        // outbox; it is not a column on the Order model.
        const { correlationId: _correlationId, ...orderFields } = extraData;
        Object.assign(data, orderFields);
      }

      const txUpdated = await tx.order.update({
        where: { id: resolvedId },
        data,
        include: orderInclude,
      });

      // Ready-to-serve items become READY once the order is confirmed
      // (payment succeeded). Prepared items stay PENDING until the chef
      // picks them up. Idempotent: re-running is a no-op for already-READY items.
      if (targetStatus === OrderStatus.CONFIRMED) {
        const readyToServeItemIds = (txUpdated.items as any[])
          .filter((item) => item.fulfillmentType === 'READY_TO_SERVE')
          .map((item) => item.id);
        if (readyToServeItemIds.length > 0) {
          await tx.orderItem.updateMany({
            where: { id: { in: readyToServeItemIds } },
            data: { status: OrderItemStatus.READY },
          });
        }
      }

      if (targetStatus === OrderStatus.CANCELLED) {
        cancelledItems = txUpdated.items.map((item: any) => ({
          foodId: item.foodId,
          quantity: item.quantity,
        }));
      }

      // Generic transition event consumed by reporting to keep live status
      // counters accurate for every stage of the order lifecycle.
      await this.outbox.save(
        {
          type: EVENT_NAMES.ORDER_STATUS_CHANGED,
          version: 1,
          data: {
            orderId: txUpdated.id,
            orderNumber: txUpdated.number,
            customerId: txUpdated.customerId ?? '',
            previousStatus: latest.status,
            status: targetStatus,
            type: txUpdated.type,
            changedAt: new Date().toISOString(),
          },
          occurredAt: new Date().toISOString(),
          correlationId: (extraData?.correlationId as string) ?? '',
        },
        tx,
      );

      if (targetStatus === OrderStatus.CONFIRMED) {
        await this.outbox.save(
          {
            type: EVENT_NAMES.ORDER_CONFIRMED,
            version: 1,
            data: {
              orderId: txUpdated.id,
              orderNumber: txUpdated.number,
              customerId: txUpdated.customerId ?? '',
              confirmedAt: new Date().toISOString(),
              tableId: txUpdated.tableId ?? undefined,
              tableLabel: txUpdated.tableLabel ?? undefined,
              tableNumber: undefined,
              type: txUpdated.type,
              prepTimeMinutes: txUpdated.prepTimeMinutes ?? undefined,
              items: txUpdated.items.map((item: any) => ({
                orderItemId: item.id,
                foodId: item.foodId,
                name: item.name,
                unitPrice: item.unitPrice.toString(),
                quantity: item.quantity,
                fulfillmentType: item.fulfillmentType,
              })),
            },
            occurredAt: new Date().toISOString(),
            correlationId: (extraData?.correlationId as string) ?? '',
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
              requestedAt: new Date().toISOString(),
            },
            occurredAt: new Date().toISOString(),
            correlationId: (extraData?.correlationId as string) ?? '',
          },
          tx,
        );
      }

      if (targetStatus === OrderStatus.PREPARING) {
        await this.outbox.save(
          {
            type: EVENT_NAMES.ORDER_PREPARING,
            version: 1,
            data: {
              orderId: txUpdated.id,
              orderNumber: txUpdated.number,
              customerId: txUpdated.customerId ?? '',
              preparingAt: new Date().toISOString(),
            },
            occurredAt: new Date().toISOString(),
            correlationId: (extraData?.correlationId as string) ?? '',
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
              cancelledAt: new Date().toISOString(),
            },
            occurredAt: new Date().toISOString(),
            correlationId: (extraData?.correlationId as string) ?? '',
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
              completedAt: new Date().toISOString(),
              total: txUpdated.total.toString(),
              deliveryFee: txUpdated.deliveryFee?.toString() ?? '0',
              type: txUpdated.type,
            },
            occurredAt: new Date().toISOString(),
            correlationId: (extraData?.correlationId as string) ?? '',
          },
          tx,
        );
      }

      if (targetStatus === OrderStatus.READY) {
        await this.outbox.save(
          {
            type: EVENT_NAMES.ORDER_READY,
            version: 1,
            data: {
              orderId: txUpdated.id,
              orderNumber: txUpdated.number,
              customerId: txUpdated.customerId ?? '',
              readyAt: new Date().toISOString(),
            },
            occurredAt: new Date().toISOString(),
            correlationId: (extraData?.correlationId as string) ?? '',
          },
          tx,
        );
      }

      return toOrderResponse(txUpdated);
    });

    if (targetStatus === OrderStatus.CANCELLED && cancelledItems.length > 0) {
      for (const item of cancelledItems) {
        await this.catalog.releaseQuantity(item.foodId, item.quantity);
      }
      // Restore ready-to-serve stock that was deducted at confirmation.
      // Prepared items are released above via reserve/release; ready-to-serve
      // items were never reserved at creation, only deducted on confirmation.
      if (order.stockDeducted) {
        for (const item of order.items ?? []) {
          if (item.fulfillmentType === 'READY_TO_SERVE') {
            await this.catalog.restoreStock(
              item.foodId,
              item.quantity,
              order.id,
              `Order ${order.number} cancellation`,
            );
          }
        }
      }
    }

    // Keep table occupancy in sync with the dine-in order lifecycle:
    // a confirmed order occupies its table until completed or cancelled.
    if (order.type === OrderType.DINE_IN && order.tableId) {
      if (targetStatus === OrderStatus.CONFIRMED) {
        await this.catalog.setTableOccupancy(order.tableId, resolvedId, true);
      } else if (
        targetStatus === OrderStatus.CANCELLED ||
        targetStatus === OrderStatus.COMPLETED
      ) {
        await this.catalog.setTableOccupancy(order.tableId, resolvedId, false);
      }
    }

    return this.orderQuery.withHandoverStaffName(updated);
  }
}
