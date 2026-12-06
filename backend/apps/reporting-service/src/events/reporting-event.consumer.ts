import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { MessagingService } from '@app/messaging/messaging.service.js';
import { ReportsService } from '../reports/reports.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { Prisma } from '@prisma/client-reporting';

interface OrderItemData {
  orderItemId: string;
  foodId: string;
  name: string;
  unitPrice: string;
  quantity: number;
}

interface OrderPlacedData {
  orderId: string;
  orderNumber: number;
  customerId: string;
  customerName: string;
  customerPhone: string;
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
  branchId: string;
  items: OrderItemData[];
}

interface OrderConfirmedData {
  orderId: string;
  orderNumber: number;
  customerId: string;
  branchId: string;
  confirmedAt: string;
  items: OrderItemData[];
  prepTimeMinutes?: number;
}

interface OrderCompletedData {
  orderId: string;
  orderNumber: number;
  customerId: string;
  branchId: string;
  completedAt: string;
  total: string;
}

interface OrderCancelledData {
  orderId: string;
  orderNumber: number;
  customerId: string;
  branchId: string;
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
  branchId: string;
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
  branchId: string;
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
  branchId: string;
  refundedAt: string;
}

interface KitchenTicketReadyData {
  ticketId: string;
  orderId: string;
  orderNumber: number;
  tableLabel?: string;
  type: string;
  branchId: string;
  items: Array<{
    ticketItemId: string;
    foodId: string;
    name: string;
    quantity: number;
  }>;
  readyAt: string;
}

interface StockLowData {
  ingredientId: string;
  ingredientName: string;
  branchId: string;
  currentStock: string;
  minimumStock: string;
  occurredAt: string;
}

interface StockItemOutData {
  ingredientId: string;
  ingredientName: string;
  branchId: string;
  currentStock: string;
  minimumStock: string;
  occurredAt: string;
}

interface StockItemRestoredData {
  ingredientId: string;
  ingredientName: string;
  branchId: string;
  previousStock: string;
  newStock: string;
  reason: string;
  occurredAt: string;
  minimumStock?: string;
}

interface BranchCreatedData {
  branchId: string;
  name: string;
  address: string;
  phone: string;
  isActive: boolean;
}

interface BranchUpdatedData {
  branchId: string;
  name?: string;
  address?: string;
  phone?: string;
  isActive?: boolean;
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
    const exchange = 'reporting.events';

    // Order events
    await this.subscribe(exchange, 'order-placed', EVENT_NAMES.ORDER_PLACED, this.handleOrderPlaced);
    await this.subscribe(exchange, 'order-confirmed', EVENT_NAMES.ORDER_CONFIRMED, this.handleOrderConfirmed);
    await this.subscribe(exchange, 'order-completed', EVENT_NAMES.ORDER_COMPLETED, this.handleOrderCompleted);
    await this.subscribe(exchange, 'order-cancelled', EVENT_NAMES.ORDER_CANCELLED, this.handleOrderCancelled);

    // Payment events
    await this.subscribe(exchange, 'payment-succeeded', EVENT_NAMES.PAYMENT_SUCCEEDED, this.handlePaymentSucceeded);
    await this.subscribe(exchange, 'payment-failed', EVENT_NAMES.PAYMENT_FAILED, this.handlePaymentFailed);
    await this.subscribe(exchange, 'payment-refunded', EVENT_NAMES.PAYMENT_REFUNDED, this.handlePaymentRefunded);

    // Kitchen events
    await this.subscribe(exchange, 'kitchen-ticket-ready', EVENT_NAMES.KITCHEN_TICKET_READY, this.handleKitchenTicketReady);

    // Inventory events
    await this.subscribe(exchange, 'stock-low', EVENT_NAMES.STOCK_LOW, this.handleStockLow);
    await this.subscribe(exchange, 'stock-item-out', EVENT_NAMES.STOCK_ITEM_OUT, this.handleStockItemOut);
    await this.subscribe(exchange, 'stock-item-restored', EVENT_NAMES.STOCK_ITEM_RESTORED, this.handleStockItemRestored);

    // Catalog events
    await this.subscribe(exchange, 'branch-created', EVENT_NAMES.BRANCH_CREATED, this.handleBranchCreated);
    await this.subscribe(exchange, 'branch-updated', EVENT_NAMES.BRANCH_UPDATED, this.handleBranchUpdated);
  }

  private async subscribe(
    exchange: string,
    queueSuffix: string,
    eventType: string,
    handler: (data: any, correlationId: string, branchId: string | null) => Promise<void>,
  ): Promise<void> {
    await this.messaging.subscribe(
      exchange,
      `reporting-service-${queueSuffix}`,
      eventType,
      async (event: any) => {
        this.logger.log(`Processing ${eventType}: ${event.id}`);
        try {
          // Check idempotency via inbox
          const isDuplicate = await this.prisma.processedEvent.findUnique({
            where: { eventId: event.id },
          });
          if (isDuplicate) {
            this.logger.log(`Duplicate event ${event.id} skipped`);
            return;
          }

          await handler.call(this, event.data, event.correlationId, event.branchId);

          // Mark as processed
          await this.prisma.processedEvent.create({
            data: {
              eventId: event.id,
              eventType: event.type,
              consumerService: 'reporting-service',
            },
          });
        } catch (error: unknown) {
          this.logger.error(`Failed to process ${eventType}: ${error instanceof Error ? error.message : 'Unknown error'}`, error instanceof Error ? error.stack : undefined);
        }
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
    branchId: string | null,
  ): Promise<void> {
    const branchIdStr = data.branchId;
    const date = this.getBusinessDate(data.orderId);
    
    await this.prisma.$transaction(async (tx) => {
      // Update DailySales - increment total orders
      await this.upsertDailySales(tx, branchIdStr, date, {
        totalOrders: { increment: 1 },
      });

      // Update OrderStatistics - increment total orders and type-specific
      await this.upsertOrderStatistics(tx, branchIdStr, date, {
        totalOrders: { increment: 1 },
        [this.getOrderTypeField(data.type)]: { increment: 1 },
      });

      // Update MenuItemSales for each item
      for (const item of data.items) {
        await this.upsertMenuItemSales(tx, branchIdStr, date, item.foodId, item.name, undefined, {
          quantitySold: { increment: item.quantity },
          revenue: { increment: new Prisma.Decimal(item.unitPrice).mul(item.quantity) },
          orderCount: { increment: 1 },
        });
      }
    });
  }

  private async handleOrderConfirmed(
    data: OrderConfirmedData,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    const branchIdStr = data.branchId;
    const date = this.getBusinessDate(data.confirmedAt);
    
    await this.prisma.$transaction(async (tx) => {
      // Update OrderStatistics - increment confirmed orders
      await this.upsertOrderStatistics(tx, branchIdStr, date, {
        confirmedOrders: { increment: 1 },
      });
    });
  }

  private async handleOrderCompleted(
    data: OrderCompletedData,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    const branchIdStr = data.branchId;
    const date = this.getBusinessDate(data.completedAt);
    const total = new Prisma.Decimal(data.total);
    
    await this.prisma.$transaction(async (tx) => {
      // Update DailySales - add sales, increment completed orders
      await this.upsertDailySales(tx, branchIdStr, date, {
        totalSales: { increment: total },
        completedOrders: { increment: 1 },
        avgOrderValue: { set: total },
      });

      // Update OrderStatistics - increment completed orders
      await this.upsertOrderStatistics(tx, branchIdStr, date, {
        completedOrders: { increment: 1 },
      });

      // Update BranchSales totals
      await this.upsertBranchSales(tx, branchIdStr, {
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
    branchId: string | null,
  ): Promise<void> {
    const branchIdStr = data.branchId;
    const date = this.getBusinessDate(data.cancelledAt);
    
    await this.prisma.$transaction(async (tx) => {
      // Update DailySales - increment cancelled orders
      await this.upsertDailySales(tx, branchIdStr, date, {
        cancelledOrders: { increment: 1 },
      });

      // Update OrderStatistics - increment cancelled orders
      await this.upsertOrderStatistics(tx, branchIdStr, date, {
        cancelledOrders: { increment: 1 },
      });

      // Update BranchSales totals
      await this.upsertBranchSales(tx, branchIdStr, {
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
    branchId: string | null,
  ): Promise<void> {
    const branchIdStr = data.branchId;
    const date = this.getBusinessDate(data.succeededAt);
    const amount = new Prisma.Decimal(data.amount);
    
    await this.prisma.$transaction(async (tx) => {
      // Update DailySales - add payment to appropriate method
      await this.upsertDailySales(tx, branchIdStr, date, {
        [this.getPaymentMethodField(data.method)]: { increment: amount },
      });

      // Update PaymentStatistics
      await this.upsertPaymentStatistics(tx, branchIdStr, date, {
        totalPayments: { increment: 1 },
        successfulPayments: { increment: 1 },
        [this.getPaymentMethodAmountField(data.method)]: { increment: amount },
      });

      // Update BranchSales payment breakdown
      await this.upsertBranchSales(tx, branchIdStr, {
        [this.getPaymentMethodSalesField(data.method)]: { increment: amount },
      });
    });
  }

  private async handlePaymentFailed(
    data: PaymentFailedData,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    const branchIdStr = data.branchId;
    const date = this.getBusinessDate(data.failedAt);
    
    await this.prisma.$transaction(async (tx) => {
      // Update PaymentStatistics
      await this.upsertPaymentStatistics(tx, branchIdStr, date, {
        totalPayments: { increment: 1 },
        failedPayments: { increment: 1 },
      });
    });
  }

  private async handlePaymentRefunded(
    data: PaymentRefundedData,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    const branchIdStr = data.branchId;
    const date = this.getBusinessDate(data.refundedAt);
    const amount = new Prisma.Decimal(data.amount);
    
    await this.prisma.$transaction(async (tx) => {
      // Update DailySales - subtract from sales (refund reduces total)
      await this.upsertDailySales(tx, branchIdStr, date, {
        totalSales: { decrement: amount },
      });

      // Update PaymentStatistics
      await this.upsertPaymentStatistics(tx, branchIdStr, date, {
        refundedPayments: { increment: 1 },
        refundAmount: { increment: amount },
      });

      // Update BranchSales
      await this.upsertBranchSales(tx, branchIdStr, {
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
    branchId: string | null,
  ): Promise<void> {
    this.logger.log(`Kitchen ticket ready for order ${data.orderId}`);
  }

  // ============================================================================
  // Inventory Event Handlers
  // ============================================================================

  private async handleStockLow(
    data: StockLowData,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    await this.prisma.inventoryAlerts.create({
      data: {
        branchId: data.branchId,
        ingredientId: data.ingredientId,
        ingredientName: data.ingredientName,
        alertType: 'LOW',
        currentStock: new Prisma.Decimal(data.currentStock),
        minimumStock: new Prisma.Decimal(data.minimumStock),
        occurredAt: new Date(data.occurredAt),
        isResolved: false,
      },
    });
  }

  private async handleStockItemOut(
    data: StockItemOutData,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    await this.prisma.inventoryAlerts.create({
      data: {
        branchId: data.branchId,
        ingredientId: data.ingredientId,
        ingredientName: data.ingredientName,
        alertType: 'OUT',
        currentStock: new Prisma.Decimal(data.currentStock),
        minimumStock: new Prisma.Decimal(data.minimumStock),
        occurredAt: new Date(data.occurredAt),
        isResolved: false,
      },
    });
  }

  private async handleStockItemRestored(
    data: StockItemRestoredData,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    // Mark previous alerts as resolved
    await this.prisma.inventoryAlerts.updateMany({
      where: {
        branchId: data.branchId,
        ingredientId: data.ingredientId,
        isResolved: false,
      },
      data: {
        isResolved: true,
        resolvedAt: new Date(data.occurredAt),
      },
    });

    // Create restoration alert
    await this.prisma.inventoryAlerts.create({
      data: {
        branchId: data.branchId,
        ingredientId: data.ingredientId,
        ingredientName: data.ingredientName,
        alertType: 'RESTORED',
        currentStock: new Prisma.Decimal(data.newStock),
        minimumStock: data.minimumStock ? new Prisma.Decimal(data.minimumStock) : new Prisma.Decimal(0),
        occurredAt: new Date(data.occurredAt),
        isResolved: true,
        resolvedAt: new Date(data.occurredAt),
      },
    });
  }

  // ============================================================================
  // Catalog Event Handlers
  // ============================================================================

  private async handleBranchCreated(
    data: BranchCreatedData,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    await this.prisma.branchSales.create({
      data: {
        branchId: data.branchId,
        totalSales: new Prisma.Decimal(0),
        totalOrders: 0,
        completedOrders: 0,
        cancelledOrders: 0,
        avgOrderValue: new Prisma.Decimal(0),
        cashSales: new Prisma.Decimal(0),
        cardSales: new Prisma.Decimal(0),
        mobileSales: new Prisma.Decimal(0),
      },
    }).catch(() => {}); // Ignore if already exists
  }

  private async handleBranchUpdated(
    data: BranchUpdatedData,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    this.logger.log(`Branch ${data.branchId} updated`);
  }

  // ============================================================================
  // Helper Methods
  // ============================================================================

  private getBusinessDate(dateStr?: string): Date {
    const date = dateStr ? new Date(dateStr) : new Date();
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
    branchId: string,
    date: Date,
    data: Record<string, IncrementData>,
  ): Promise<void> {
    const updateData: Record<string, any> = {};
    for (const [key, value] of Object.entries(data)) {
      if (value.increment !== undefined) {
        updateData[key] = { increment: this.toDecimal(value.increment) };
      } else if (value.decrement !== undefined) {
        updateData[key] = { decrement: this.toDecimal(value.decrement) };
      } else if (value.set !== undefined) {
        updateData[key] = value.set instanceof Date ? value.set : this.toDecimal(value.set);
      }
    }

    await tx.dailySales.upsert({
      where: { branchId_date: { branchId, date } },
      create: {
        branchId,
        date,
        totalSales: new Prisma.Decimal(0),
        totalOrders: 0,
        completedOrders: 0,
        cancelledOrders: 0,
        avgOrderValue: new Prisma.Decimal(0),
        cashSales: new Prisma.Decimal(0),
        cardSales: new Prisma.Decimal(0),
        mobileSales: new Prisma.Decimal(0),
        ...updateData,
      },
      update: updateData,
    });
  }

  private async upsertOrderStatistics(
    tx: any,
    branchId: string,
    date: Date,
    data: Record<string, { increment: number }>,
  ): Promise<void> {
    const updateData: Record<string, any> = {};
    for (const [key, value] of Object.entries(data)) {
      if (value.increment !== undefined) {
        updateData[key] = { increment: value.increment };
      }
    }

    await tx.orderStatistics.upsert({
      where: { branchId_date: { branchId, date } },
      create: {
        branchId,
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
        ...updateData,
      },
      update: updateData,
    });
  }

  private async upsertMenuItemSales(
    tx: any,
    branchId: string,
    date: Date,
    foodId: string,
    foodName: string,
    categoryId: string | undefined,
    data: Record<string, IncrementData>,
  ): Promise<void> {
    const updateData: Record<string, any> = {};
    for (const [key, value] of Object.entries(data)) {
      if (value.increment !== undefined) {
        updateData[key] = { increment: this.toDecimal(value.increment) };
      }
    }

    await tx.menuItemSales.upsert({
      where: { branchId_foodId_date: { branchId, foodId, date } },
      create: {
        branchId,
        foodId,
        foodName,
        categoryId: categoryId || null,
        categoryName: null,
        date,
        quantitySold: 0,
        revenue: new Prisma.Decimal(0),
        orderCount: 0,
        ...updateData,
      },
      update: updateData,
    });
  }

  private async upsertPaymentStatistics(
    tx: any,
    branchId: string,
    date: Date,
    data: Record<string, { increment: number | Prisma.Decimal }>,
  ): Promise<void> {
    const updateData: Record<string, any> = {};
    for (const [key, value] of Object.entries(data)) {
      if (value.increment !== undefined) {
        updateData[key] = { increment: this.toDecimal(value.increment) };
      }
    }

    await tx.paymentStatistics.upsert({
      where: { branchId_date: { branchId, date } },
      create: {
        branchId,
        date,
        totalPayments: 0,
        successfulPayments: 0,
        failedPayments: 0,
        refundedPayments: 0,
        cashAmount: new Prisma.Decimal(0),
        cardAmount: new Prisma.Decimal(0),
        mobileAmount: new Prisma.Decimal(0),
        refundAmount: new Prisma.Decimal(0),
        ...updateData,
      },
      update: updateData,
    });
  }

  private async upsertBranchSales(
    tx: any,
    branchId: string,
    data: Record<string, IncrementData>,
  ): Promise<void> {
    const updateData: Record<string, any> = {};
    for (const [key, value] of Object.entries(data)) {
      if (value.increment !== undefined) {
        updateData[key] = { increment: this.toDecimal(value.increment) };
      } else if (value.decrement !== undefined) {
        updateData[key] = { decrement: this.toDecimal(value.decrement) };
      } else if (value.set !== undefined) {
        updateData[key] = value.set instanceof Date ? value.set : this.toDecimal(value.set);
      }
    }

    await tx.branchSales.upsert({
      where: { branchId },
      create: {
        branchId,
        totalSales: new Prisma.Decimal(0),
        totalOrders: 0,
        completedOrders: 0,
        cancelledOrders: 0,
        avgOrderValue: new Prisma.Decimal(0),
        cashSales: new Prisma.Decimal(0),
        cardSales: new Prisma.Decimal(0),
        mobileSales: new Prisma.Decimal(0),
        ...updateData,
      },
      update: updateData,
    });
  }

  private toDecimal(value: DecimalInput): Prisma.Decimal {
    if (value instanceof Prisma.Decimal) return value;
    return new Prisma.Decimal(value);
  }
}