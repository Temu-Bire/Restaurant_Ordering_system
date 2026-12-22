import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { MessagingService } from '@app/messaging/messaging.service.js';
import { TicketsService } from '../tickets/tickets.service.js';
import { StationsService } from '../stations/stations.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
import { resolveOrderEventsExchange } from '@app/messaging/exchanges.js';
import { TicketItemStatus } from '@prisma/client-kitchen';

interface OrderItemData {
  orderItemId: string;
  foodId: string;
  name: string;
  unitPrice: string;
  quantity: number;
  /** Fulfillment type snapshot: READY_TO_SERVE items bypass the kitchen. */
  fulfillmentType?: string;
}

interface OrderConfirmedData {
  orderId: string;
  orderNumber: number;
  customerId: string;
  confirmedAt: string;
  tableId?: string;
  tableLabel?: string;
  type?: string;
  items: OrderItemData[];
  prepTimeMinutes?: number;
}

interface OrderCancelledData {
  orderId: string;
  orderNumber: number;
  customerId: string;
  cancelledAt: string;
  reason?: string;
}

@Injectable()
export class KitchenEventConsumer implements OnModuleInit {
  private readonly logger = new Logger(KitchenEventConsumer.name);

  constructor(
    private readonly messaging: MessagingService,
    private readonly ticketsService: TicketsService,
    private readonly stationsService: StationsService,
    private readonly prisma: PrismaService,
  ) {}

  async onModuleInit(): Promise<void> {
    const exchange = resolveOrderEventsExchange();

    // Consume order.confirmed from Order Service
    await this.messaging.subscribe(
      exchange,
      'kitchen-service-order-confirmed',
      EVENT_NAMES.ORDER_CONFIRMED,
      async (event: any) => {
        this.logger.log(`Processing order.confirmed: ${event.id}`);
        await this.handleOrderConfirmed(event.data);
      },
      'kitchen-service',
    );

    // Consume order.cancelled from Order Service
    await this.messaging.subscribe(
      exchange,
      'kitchen-service-order-cancelled',
      EVENT_NAMES.ORDER_CANCELLED,
      async (event: any) => {
        this.logger.log(`Processing order.cancelled: ${event.id}`);
        await this.handleOrderCancelled(event.data);
      },
      'kitchen-service',
    );
  }

  private async handleOrderConfirmed(data: OrderConfirmedData): Promise<void> {
    await this.stationsService.ensureDefaultStations();

    // Check if ticket already exists
    const existingTicket = await this.ticketsService.findByOrderId(data.orderId);
    if (existingTicket) {
      this.logger.log(`Ticket already exists for order ${data.orderId}, skipping creation`);
      return;
    }

    // Only PREPARED products create kitchen tasks; READY_TO_SERVE items bypass
    // the kitchen and go straight to the waiter workflow. Orders containing no
    // prepared products get no kitchen ticket.
    const preparedItems = data.items.filter(
      (i) => !i.fulfillmentType || i.fulfillmentType === 'PREPARED',
    );
    if (preparedItems.length === 0) {
      this.logger.log(
        `Order ${data.orderNumber} has no prepared items; no kitchen ticket created`,
      );
      return;
    }

    const itemsWithStations = await this.routeItemsToStations(preparedItems);
    const parsedTableNumber = data.tableLabel
      ? (() => {
          const match = /(\d+)/.exec(data.tableLabel);
          return match ? parseInt(match[1], 10) : undefined;
        })()
      : undefined;

    // Create ticket with items
    await this.ticketsService.create({
      orderId: data.orderId,
      orderNumber: data.orderNumber,
      tableId: data.tableId,
      tableNumber: parsedTableNumber,
      items: itemsWithStations,
      priority: data.prepTimeMinutes ? Math.max(0, 60 - data.prepTimeMinutes) : 0,
    });

    this.logger.log(`Created kitchen ticket for order ${data.orderNumber}`);
  }

  private async handleOrderCancelled(data: OrderCancelledData): Promise<void> {
    const ticket = await this.ticketsService.findByOrderId(data.orderId);
    if (!ticket) {
      this.logger.log(`No ticket found for cancelled order ${data.orderId}`);
      return;
    }

    // Cancel the ticket and all its items
    await this.ticketsService.cancelTicket(ticket.id);

    this.logger.log(`Cancelled kitchen ticket for order ${data.orderNumber}`);
  }

  private async routeItemsToStations(
    items: OrderItemData[],
  ): Promise<Array<{
    foodId: string;
    foodName: string;
    quantity: number;
    unitPrice: string;
    status: TicketItemStatus;
    modifiers: any[];
    stationId?: string;
  }>> {
    // Get all stations for this branch
    const stations = await this.stationsService.findAll(1, 100, true);
    
    // Build a map of food categories to station types
    // This is a simple routing - in production, you might have a food-to-station mapping table
    const stationTypeMap = new Map<string, StationType>();
    for (const station of stations.data) {
      if (station.isActive) {
        stationTypeMap.set(station.name.toLowerCase(), station.type);
      }
    }

    // Default routing based on food name keywords
    const routeItem = (item: OrderItemData) => {
      const name = item.name.toLowerCase();
      let targetStationType: StationType = StationType.GENERAL;

      // Simple keyword-based routing
      if (name.includes('grill') || name.includes('steak') || name.includes('burger') || name.includes('kebab')) {
        targetStationType = StationType.GRILL;
      } else if (name.includes('fry') || name.includes('chips') || name.includes('nugget') || name.includes('fish')) {
        targetStationType = StationType.FRYER;
      } else if (name.includes('salad') || name.includes('vegetable') || name.includes('greens')) {
        targetStationType = StationType.SALAD;
      } else if (name.includes('dessert') || name.includes('cake') || name.includes('ice cream') || name.includes('pudding')) {
        targetStationType = StationType.DESSERT;
      } else if (name.includes('drink') || name.includes('juice') || name.includes('soda') || name.includes('water') || name.includes('coffee') || name.includes('tea')) {
        targetStationType = StationType.DRINKS;
      } else if (name.includes('prep') || name.includes('soup') || name.includes('starter')) {
        targetStationType = StationType.PREP;
      } else if (name.includes('pastry') || name.includes('bread') || name.includes('croissant')) {
        targetStationType = StationType.PASTRY;
      }

      // Find the first active station of the target type
      const targetStation = stations.data.find(
        (s) => s.type === targetStationType && s.isActive,
      );

      return {
        foodId: item.foodId,
        foodName: item.name,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        status: TicketItemStatus.PENDING,
        modifiers: [],
        stationId: targetStation?.id,
      };
    };

    return items.map(routeItem);
  }
}

// Need to import StationType
import { StationType } from '@prisma/client-kitchen';