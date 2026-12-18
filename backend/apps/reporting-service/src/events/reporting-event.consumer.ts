import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { MessagingService } from '@app/messaging/messaging.service.js';
import { ReportsService } from '../reports/reports.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { resolveOrderEventsExchange, resolvePaymentEventsExchange, resolveKitchenEventsExchange } from '@app/messaging/exchanges.js';
import { Prisma } from '@prisma/client-reporting';

interface OrderItemData {
  orderItemId: string;
  foodId: string;
  name: string;
  unitPrice: string;
  quantity: number;
  categoryId?: string;
  categoryName?: string;
}

interface OrderPlacedData {
  orderId: string;
  orderNumber: number;
  customerId: string;
  customerName: string;
  customerPhone: string;
  placedAt: string;
  type: string;
  status: string;
  subtotal: string;
  deliveryFee: string;
  tax: string;
  total: string;
  addressId?: string;
  deliveryAddressText?: string;
  deliveryDistanceKm?: string;
  tableId?: string;
  tableLabel?: string;
  partySize?: number;
  items: OrderItemData[];
}

interface OrderStatusChangedData {
  orderId: string;
  orderNumber: number;
  customerId: string;
  previousStatus: string;
  status: string;
  type: string;
  changedAt: string;
}

interface OrderCompletedData {
  orderId: string;
  orderNumber: number;
  customerId: string;
  completedAt: string;
  total: string;
  deliveryFee?: string;
  type?: string;
}

interface OrderCancelledData {
  orderId: string;
  orderNumber: number;
  customerId: string;
  cancelledAt: string;
  reason?: string;
}

interface PaymentSucceededData {
  paymentId: string;
  orderId: string;
  orderNumber: number;
  customerId: string;
  amount: string;
  currency: string;
  method: string;
  transactionId?: string;
  succeededAt: string;
}

interface PaymentFailedData {
  paymentId: string;
  orderId: string;
  orderNumber: number;
  customerId: string;
  amount: string;
  currency: string;
  method: string;
  reason: string;
  failedAt: string;
}

interface PaymentRefundedData {
  paymentId: string;
  orderId: string;
  orderNumber: number;
  customerId: string;
  amount: string;
  currency: string;
  reason: string;
  refundedAt: string;
}

interface KitchenTicketReadyData {
  ticketId: string;
  orderId: string;
  orderNumber: number;
  tableLabel?: string;
  type: string;
  items: Array<{
    ticketItemId: string;
    foodId: string;
    name: string;
    quantity: number;
  }>;
  readyAt: string;
}

type DecimalInput = Prisma.Decimal | number | string;

interface IncrementData {
  increment?: DecimalInput;
  decrement?: DecimalInput;
  set?: DecimalInput | Date;
}

@Injectable()
export class ReportingEventConsumer implements OnModuleInit {
  private readonly logger = new Logger(ReportingEventConsumer.name);

  constructor(
    private readonly messaging: MessagingService,
    private readonly reportsService: ReportsService,
    private readonly prisma: PrismaService,
    private readonly transactionalOutbox: TransactionalOutbox,
  ) {}

  async onModuleInit(): Promise<void> {
    const orderExchange = resolveOrderEventsExchange();
    const paymentExchange = resolvePaymentEventsExchange();
    const kitchenExchange = resolveKitchenEventsExchange();

    // Order events
    await this.subscribe(orderExchange, 'order-placed', EVENT_NAMES.ORDER_PLACED, this.handleOrderPlaced);
    await this.subscribe(orderExchange, 'order-status-changed', EVENT_NAMES.ORDER_STATUS_CHANGED, this.handleOrderStatusChanged);
    await this.subscribe(orderExchange, 'order-completed', EVENT_NAMES.ORDER_COMPLETED, this.handleOrderCompleted);
    await this.subscribe(orderExchange, 'order-cancelled', EVENT_NAMES.ORDER_CANCELLED, this.handleOrderCancelled);

    // Payment events
    await this.subscribe(paymentExchange, 'payment-succeeded', EVENT_NAMES.PAYMENT_SUCCEEDED, this.handlePaymentSucceeded);
    await this.subscribe(paymentExchange, 'payment-failed', EVENT_NAMES.PAYMENT_FAILED, this.handlePaymentFailed);
    await this.subscribe(paymentExchange, 'payment-refunded', EVENT_NAMES.PAYMENT_REFUNDED, this.handlePaymentRefunded);

    // Kitchen events
    await this.subscribe(kitchenExchange, 'kitchen-ticket-ready', EVENT_NAMES.KITCHEN_TICKET_READY, this.handleKitchenTicketReady);
  }

  private async subscribe(
    exchange: string,
    queueSuffix: string,
    eventType: string,
    handler: (data: any, correlationId: string) => Promise<void>,
  ): Promise<void> {
    await this.messaging.subscribe(
      exchange,
      `reporting-service-${queueSuffix}`,
      eventType,
      async (event: any) => {
        this.logger.log(`Processing ${eventType}: ${event.id}`);
        // Errors are intentionally not swallowed: RabbitMqConsumer retries
        // and ultimately dead-letters them instead of marking them processed.
        await handler.call(this, event.data, event.correlationId);
      },
      'reporting-service',
    );
  }

  // ============================================================================
  // Order Event Handlers
  // ============================================================================

  private async handleOrderPlaced(
    data: OrderPlacedData,
    correlationId: string,
  ): Promise<void> {
    const date = this.getBusinessDate(data.placedAt);
    
    await this.prisma.$transaction(async (tx) => {
      // Update DailySales - increment total orders
      await this.upsertDailySales(tx, date, {
        totalOrders: { increment: 1 },
      });

      // Update OrderStatistics - increment total and type-specific counts;
      // new orders always start in PENDING.
      await this.upsertOrderStatistics(tx, date, {
        totalOrders: { increment: 1 },
        pendingOrders: { increment: 1 },
        [this.getOrderTypeField(data.type)]: { increment: 1 },
      });

      // Update MenuItemSales for each item
      for (const item of data.items) {
        await this.upsertMenuItemSales(
          tx,
          date,
          item.foodId,
          item.name,
          item.categoryId,
          item.categoryName,
          {
            quantitySold: { increment: item.quantity },
            revenue: { increment: new Prisma.Decimal(item.unitPrice).mul(item.quantity) },
            orderCount: { increment: 1 },
          },
        );
      }
    });
  }

  private async handleOrderStatusChanged(
    data: OrderStatusChangedData,
    correlationId: string,
  ): Promise<void> {
    const currentField = this.getOrderStatusField(data.status);
    const previousField = this.getOrderStatusField(data.previousStatus);
    if (!currentField && !previousField) return;

    const date = this.getBusinessDate(data.changedAt);
    const updates: Record<string, IncrementData> = {};
    if (previousField && previousField !== currentField) {
      updates[previousField] = { decrement: 1 };
    }
    if (currentField && previousField !== currentField) {
      updates[currentField] = { increment: 1 };
    }
    if (Object.keys(updates).length === 0) return;

    await this.prisma.$transaction(async (tx) => {
      await this.upsertOrderStatistics(tx, date, updates);
    });
  }

  private async handleOrderCompleted(
    data: OrderCompletedData,
    correlationId: string,
  ): Promise<void> {
    const date = this.getBusinessDate(data.completedAt);
    const total = new Prisma.Decimal(data.total);
    
    await this.prisma.$transaction(async (tx) => {
      // Update DailySales - add sales, increment completed orders
      await this.upsertDailySales(tx, date, {
        totalSales: { increment: total },
        completedOrders: { increment: 1 },
      });

      // OrderStatistics status counters are maintained by order.status-changed;
      // here we only accumulate delivery fees for completed orders.
      await this.upsertOrderStatistics(tx, date, {
        deliveryFees: { increment: new Prisma.Decimal(data.deliveryFee ?? 0) },
      });

      // Update BranchSales totals
      await this.upsertBranchSales(tx, {
        totalSales: { increment: total },
        totalOrders: { increment: 1 },
        completedOrders: { increment: 1 },
        lastOrderAt: { set: new Date(data.completedAt) },
      });
    });
  }

  private async handleOrderCancelled(
    data: OrderCancelledData,
    correlationId: string,
  ): Promise<void> {
    const date = this.getBusinessDate(data.cancelledAt);
    
    await this.prisma.$transaction(async (tx) => {
      // Update DailySales - increment cancelled orders
      await this.upsertDailySales(tx, date, {
        cancelledOrders: { increment: 1 },
      });

      // Update BranchSales totals
      await this.upsertBranchSales(tx, {
        cancelledOrders: { increment: 1 },
      });
    });
  }

  // ============================================================================
  // Payment Event Handlers
  // ============================================================================

  private async handlePaymentSucceeded(
    data: PaymentSucceededData,
    correlationId: string,
  ): Promise<void> {
    const date = this.getBusinessDate(data.succeededAt);
    const amount = new Prisma.Decimal(data.amount);
    
    await this.prisma.$transaction(async (tx) => {
      // Update DailySales - add payment to appropriate method
      await this.upsertDailySales(tx, date, {
        [this.getPaymentMethodField(data.method)]: { increment: amount },
      });

      // Update PaymentStatistics
      await this.upsertPaymentStatistics(tx, date, {
        totalPayments: { increment: 1 },
        successfulPayments: { increment: 1 },
        [this.getPaymentMethodAmountField(data.method)]: { increment: amount },
      });

      // Update BranchSales payment breakdown
      await this.upsertBranchSales(tx, {
        [this.getPaymentMethodSalesField(data.method)]: { increment: amount },
      });
    });
  }

  private async handlePaymentFailed(
    data: PaymentFailedData,
    correlationId: string,
  ): Promise<void> {
    const date = this.getBusinessDate(data.failedAt);
    
    await this.prisma.$transaction(async (tx) => {
      // Update PaymentStatistics
      await this.upsertPaymentStatistics(tx, date, {
        totalPayments: { increment: 1 },
        failedPayments: { increment: 1 },
      });
    });
  }

  private async handlePaymentRefunded(
    data: PaymentRefundedData,
    correlationId: string,
  ): Promise<void> {
    const date = this.getBusinessDate(data.refundedAt);
    const amount = new Prisma.Decimal(data.amount);
    
    await this.prisma.$transaction(async (tx) => {
      // Update DailySales - subtract from sales (refund reduces total)
      await this.upsertDailySales(tx, date, {
        totalSales: { decrement: amount },
      });

      // Update PaymentStatistics
      await this.upsertPaymentStatistics(tx, date, {
        refundedPayments: { increment: 1 },
        refundAmount: { increment: amount },
      });

      // Update BranchSales
      await this.upsertBranchSales(tx, {
        totalSales: { decrement: amount },
      });
    });
  }

  // ============================================================================
  // Kitchen Event Handlers
  // ============================================================================

  private async handleKitchenTicketReady(
    data: KitchenTicketReadyData,
    correlationId: string,
  ): Promise<void> {
    this.logger.log(`Kitchen ticket ready for order ${data.orderId}`);
  }

  // ============================================================================
  // Helper Methods
  // ============================================================================

  private getBusinessDate(dateStr?: string): Date {
    const parsed = dateStr ? new Date(dateStr) : new Date();
    const date = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
    // Convert to Addis Ababa timezone (UTC+3) for business date
    const addisDate = new Date(date.getTime() + 3 * 60 * 60 * 1000);
    addisDate.setUTCHours(0, 0, 0, 0);
    return addisDate;
  }

  private getOrderTypeField(type: string): string {
    switch (type) {
      case 'DINE_IN': return 'dineInOrders';
      case 'TAKEAWAY': return 'takeawayOrders';
      case 'DELIVERY': return 'deliveryOrders';
      default: return 'totalOrders';
    }
  }

  private getOrderStatusField(status: string): string | undefined {
    switch (status?.toUpperCase()) {
      case 'PENDING': return 'pendingOrders';
      case 'CONFIRMED': return 'confirmedOrders';
      case 'PREPARING': return 'preparingOrders';
      case 'READY': return 'readyOrders';
      case 'SERVED': return 'servedOrders';
      case 'PICKED_UP': return 'pickedUpOrders';
      case 'OUT_FOR_DELIVERY': return 'outForDeliveryOrders';
      case 'DELIVERED': return 'deliveredOrders';
      case 'COMPLETED': return 'completedOrders';
      case 'CANCELLED': return 'cancelledOrders';
      default: return undefined;
    }
  }

  private getPaymentMethodField(method: string): string {
    switch (method) {
      case 'CASH': return 'cashSales';
      case 'CARD': return 'cardSales';
      case 'MOBILE': return 'mobileSales';
      default: return 'cashSales';
    }
  }

  private getPaymentMethodAmountField(method: string): string {
    switch (method) {
      case 'CASH': return 'cashAmount';
      case 'CARD': return 'cardAmount';
      case 'MOBILE': return 'mobileAmount';
      default: return 'cashAmount';
    }
  }

  private getPaymentMethodSalesField(method: string): string {
    switch (method) {
      case 'CASH': return 'cashSales';
      case 'CARD': return 'cardSales';
      case 'MOBILE': return 'mobileSales';
      default: return 'cashSales';
    }
  }

  private async upsertDailySales(
    tx: any,
    date: Date,
    data: Record<string, IncrementData>,
  ): Promise<void> {
    const { createData, updateData } = this.buildAggregateData(data, [
      'totalSales',
      'cashSales',
      'cardSales',
      'mobileSales',
    ]);

    await tx.dailySales.upsert({
      where: { date },
      create: {
        date,
        totalSales: new Prisma.Decimal(0),
        totalOrders: 0,
        completedOrders: 0,
        cancelledOrders: 0,
        avgOrderValue: new Prisma.Decimal(0),
        cashSales: new Prisma.Decimal(0),
        cardSales: new Prisma.Decimal(0),
        mobileSales: new Prisma.Decimal(0),
        ...createData,
      },
      update: updateData,
    });

    // avgOrderValue must always be a true average (total sales / completed
    // orders), never the most recent order total.
    const row = await tx.dailySales.findUnique({ where: { date } });
    if (row) {
      const avg =
        row.completedOrders > 0
          ? row.totalSales.div(row.completedOrders)
          : new Prisma.Decimal(0);
      await tx.dailySales.update({
        where: { date },
        data: { avgOrderValue: avg },
      });
    }
  }

  private async upsertOrderStatistics(
    tx: any,
    date: Date,
    data: Record<string, IncrementData>,
  ): Promise<void> {
    const { createData, updateData } = this.buildAggregateData(data, ['deliveryFees']);

    await tx.orderStatistics.upsert({
      where: { date },
      create: {
        date,
        totalOrders: 0,
        pendingOrders: 0,
        confirmedOrders: 0,
        preparingOrders: 0,
        readyOrders: 0,
        completedOrders: 0,
        cancelledOrders: 0,
        servedOrders: 0,
        pickedUpOrders: 0,
        outForDeliveryOrders: 0,
        deliveredOrders: 0,
        dineInOrders: 0,
        takeawayOrders: 0,
        deliveryOrders: 0,
        ...createData,
      },
      update: updateData,
    });
  }

  private async upsertMenuItemSales(
    tx: any,
    date: Date,
    foodId: string,
    foodName: string,
    categoryId: string | undefined,
    categoryName: string | undefined,
    data: Record<string, IncrementData>,
  ): Promise<void> {
    const { createData, updateData } = this.buildAggregateData(data, ['revenue']);

    await tx.menuItemSales.upsert({
      where: { foodId_date: { foodId, date } },
      create: {
        foodId,
        foodName,
        categoryId: categoryId || null,
        categoryName: categoryName || null,
        date,
        quantitySold: 0,
        revenue: new Prisma.Decimal(0),
        orderCount: 0,
        ...createData,
      },
      update: {
        foodName,
        ...(categoryId ? { categoryId } : {}),
        ...(categoryName ? { categoryName } : {}),
        ...updateData,
      },
    });
  }

  private async upsertPaymentStatistics(
    tx: any,
    date: Date,
    data: Record<string, { increment: number | Prisma.Decimal }>,
  ): Promise<void> {
    const { createData, updateData } = this.buildAggregateData(data, [
      'cashAmount',
      'cardAmount',
      'mobileAmount',
      'refundAmount',
    ]);

    await tx.paymentStatistics.upsert({
      where: { date },
      create: {
        date,
        totalPayments: 0,
        successfulPayments: 0,
        failedPayments: 0,
        refundedPayments: 0,
        cashAmount: new Prisma.Decimal(0),
        cardAmount: new Prisma.Decimal(0),
        mobileAmount: new Prisma.Decimal(0),
        refundAmount: new Prisma.Decimal(0),
        ...createData,
      },
      update: updateData,
    });
  }

  private async upsertBranchSales(
    tx: any,
    data: Record<string, IncrementData>,
  ): Promise<void> {
    const { createData, updateData } = this.buildAggregateData(
      data,
      ['totalSales', 'cashSales', 'cardSales', 'mobileSales'],
      ['lastOrderAt'],
    );

    await tx.branchSales.upsert({
      where: { id: 'global' },
      create: {
        id: 'global',
        totalSales: new Prisma.Decimal(0),
        totalOrders: 0,
        completedOrders: 0,
        cancelledOrders: 0,
        avgOrderValue: new Prisma.Decimal(0),
        cashSales: new Prisma.Decimal(0),
        cardSales: new Prisma.Decimal(0),
        mobileSales: new Prisma.Decimal(0),
        ...createData,
      },
      update: updateData,
    });

    const row = await tx.branchSales.findUnique({ where: { id: 'global' } });
    if (row) {
      const avg =
        row.completedOrders > 0
          ? row.totalSales.div(row.completedOrders)
          : new Prisma.Decimal(0);
      await tx.branchSales.update({
        where: { id: 'global' },
        data: { avgOrderValue: avg },
      });
    }
  }

  private toDecimal(value: DecimalInput): Prisma.Decimal {
    if (value instanceof Prisma.Decimal) return value;
    return new Prisma.Decimal(value);
  }

  /**
   * Prisma does not accept atomic operations (`{ increment }`) inside a
   * `create` payload, and Int columns must receive plain numbers (not
   * Decimal). This builds both the `create` values and the `update` atomic
   * operations, using `decimalFields` to decide the column type.
   */
  private buildAggregateData(
    data: Record<string, IncrementData>,
    decimalFields: readonly string[],
    dateFields: readonly string[] = [],
  ): { createData: Record<string, unknown>; updateData: Record<string, unknown> } {
    const decimals = new Set(decimalFields);
    const dates = new Set(dateFields);
    const createData: Record<string, unknown> = {};
    const updateData: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(data)) {
      if (value.set !== undefined) {
        createData[key] = value.set;
        updateData[key] = value.set;
        continue;
      }

      if (dates.has(key)) {
        continue;
      }

      if (decimals.has(key)) {
        if (value.increment !== undefined) {
          const amount = this.toDecimal(value.increment);
          createData[key] = amount;
          updateData[key] = { increment: amount };
        } else if (value.decrement !== undefined) {
          const amount = this.toDecimal(value.decrement);
          createData[key] = new Prisma.Decimal(0).minus(amount);
          updateData[key] = { decrement: amount };
        }
        continue;
      }

      if (value.increment !== undefined) {
        const amount = Number(value.increment);
        createData[key] = amount;
        updateData[key] = { increment: amount };
      } else if (value.decrement !== undefined) {
        const amount = Number(value.decrement);
        createData[key] = -amount;
        updateData[key] = { decrement: amount };
      }
    }

    return { createData, updateData };
  }
}