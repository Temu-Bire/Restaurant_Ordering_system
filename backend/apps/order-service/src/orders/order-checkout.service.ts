import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  OrderStatus,
  OrderType,
  TableStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { CatalogClient } from '../clients/catalog-client.js';
import { IdentityClient } from '../clients/identity-client.js';
import { TablesService } from '../tables/tables.service.js';
import { DeliveryService } from '../delivery/delivery.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { EVENT_NAMES, OrderPlacedPayload } from '@app/contracts/events.js';
import { mergeItems, calculatePrepTimeMinutes } from './helpers/order-items.helper.js';
import { toOrderResponse, orderInclude, OrderResponse } from './dto/order-response.js';
import { CreateOrderDto } from './dto/create-order.dto.js';

const AUTO_CANCEL_WINDOW_MS = 15 * 60 * 1000;

export interface CreateOrderContext {
  customerId: string;
  dto: CreateOrderDto;
  branchId: string;
  correlationId: string;
}

@Injectable()
export class OrderCheckoutService {
  private readonly logger = new Logger(OrderCheckoutService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogClient,
    private readonly identity: IdentityClient,
    private readonly tables: TablesService,
    private readonly delivery: DeliveryService,
    private readonly outbox: TransactionalOutbox,
  ) {}

  async create(ctx: CreateOrderContext): Promise<OrderResponse> {
    const { customerId, dto, branchId, correlationId } = ctx;

    const settings = await this.catalog.getSettings(branchId);
    const typeEnabled =
      dto.type === OrderType.DINE_IN
        ? settings.dineInEnabled
        : dto.type === OrderType.TAKEAWAY
          ? settings.takeawayEnabled
          : settings.deliveryEnabled;
    if (!typeEnabled) {
      throw new BadRequestException('That order type is not available at this branch');
    }

    const merged = mergeItems(dto.items);

    const lines: {
      foodId: string;
      name: string;
      unitPrice: Prisma.Decimal;
      quantity: number;
    }[] = [];
    let subtotal = new Prisma.Decimal(0);

    for (const item of merged) {
      const price = await this.catalog.getFoodPrice(item.foodId, branchId);
      if (!price.isAvailable) {
        throw new BadRequestException(`${price.name} is unavailable`);
      }
      const unitPrice = new Prisma.Decimal(price.unitPrice);
      subtotal = subtotal.add(unitPrice.mul(item.quantity));
      lines.push({ foodId: item.foodId, name: price.name, unitPrice, quantity: item.quantity });
    }

    const tax = subtotal.mul(new Prisma.Decimal(settings.taxRate)).div(100).toDecimalPlaces(2);

    let deliveryFee = new Prisma.Decimal(0);
    let deliveryDistanceKm: Prisma.Decimal | null = null;
    let deliveryAddressText: string | null = null;
    let addressId: string | null = null;
    let tableId: string | null = null;
    let tableLabel: string | null = null;
    let partySize: number | null = null;
    let heldUntil: Date | null = null;
    let pickupInstructions: string | null = null;

    if (dto.type === OrderType.DINE_IN) {
      partySize = dto.partySize ?? 2;
      if (partySize < 1) {
        throw new BadRequestException('Please specify a valid party size for dine-in');
      }
      const table = await this.tables.findAvailableForParty(branchId, partySize);
      tableId = table.id;
      tableLabel = table.name;
      heldUntil = new Date(Date.now() + AUTO_CANCEL_WINDOW_MS);
    } else if (dto.type === OrderType.TAKEAWAY) {
      pickupInstructions =
        dto.pickupInstructions?.trim() ||
        'Please show your order ID at the restaurant takeaway counter.';
    } else if (dto.type === OrderType.DELIVERY) {
      if (!dto.addressId && !(dto.latitude != null && dto.longitude != null)) {
        throw new BadRequestException('A delivery address is required for delivery orders');
      }

      let latitude: number | null = null;
      let longitude: number | null = null;

      if (dto.addressId) {
        const address = await this.identity.getAddress(dto.addressId, customerId);
        if (!address) {
          throw new BadRequestException('Selected delivery address was not found or does not belong to you');
        }
        addressId = address.id;
        latitude = address.latitude;
        longitude = address.longitude;
        deliveryAddressText = `${address.recipientName} (${address.phone}) - ${address.building ? address.building + ', ' : ''}${address.street}, ${address.area}, ${address.city}${address.landmark ? ' (Near ' + address.landmark + ')' : ''}`;
      }

      if (latitude != null && longitude != null) {
        const quote = await this.delivery.calculateQuote({
          latitude,
          longitude,
          subtotal: subtotal.toNumber(),
          branchId,
        });
        if (!quote.eligible) {
          throw new BadRequestException(quote.message);
        }
        deliveryDistanceKm = new Prisma.Decimal(quote.distanceKm);
        deliveryFee = new Prisma.Decimal(quote.fee);
      }
    }

    const total = subtotal.add(deliveryFee).add(tax).toDecimalPlaces(2);
    const prepTimeMinutes = calculatePrepTimeMinutes(
      merged.reduce((acc, curr) => acc + curr.quantity, 0),
    );

    const result = await this.prisma.$transaction(async (tx) => {
      if (dto.type === OrderType.DINE_IN && tableId) {
        const reserved = await tx.restaurantTable.updateMany({
          where: {
            id: tableId,
            branchId,
            OR: [
              { status: TableStatus.AVAILABLE },
              { status: TableStatus.FREE },
              {
                status: TableStatus.RESERVED,
                heldUntil: { lt: new Date() },
                activeOrderId: null,
              },
            ],
          },
          data: {
            status: TableStatus.RESERVED,
            heldUntil,
            activeOrderId: null,
          },
        });
        if (reserved.count === 0) {
          throw new ConflictException(
            'The selected table was just reserved by another guest. Please try again.',
          );
        }
      }

      const order = await tx.order.create({
        data: {
          idempotencyKey: dto.idempotencyKey ?? undefined,
          branchId,
          customerId,
          customerName: 'Customer',
          customerPhone: undefined,
          type: dto.type,
          status: OrderStatus.PENDING,
          partySize,
          prepTimeMinutes,
          tableId,
          tableLabel,
          heldUntil,
          addressId,
          deliveryDistanceKm,
          deliveryAddressText,
          pickupInstructions,
          subtotal: subtotal.toDecimalPlaces(2),
          deliveryFee,
          tax,
          total,
          items: {
            create: lines.map((line) => ({
              foodId: line.foodId,
              name: line.name,
              unitPrice: line.unitPrice,
              quantity: line.quantity,
            })),
          },
        },
        include: orderInclude,
      });

      await this.outbox.save(
        {
          type: EVENT_NAMES.ORDER_PLACED,
          version: 1,
          data: this.buildOrderPlacedPayload(order, lines, correlationId, branchId),
          occurredAt: new Date().toISOString(),
          correlationId,
          branchId,
        },
        tx,
      );

      return order;
    });

    return toOrderResponse(result);
  }

  private buildOrderPlacedPayload(
    order: any,
    lines: any[],
    correlationId: string,
    branchId: string,
  ): OrderPlacedPayload {
    return {
      orderId: order.id,
      orderNumber: order.number,
      customerId: order.customerId ?? '',
      customerName: order.customerName,
      customerPhone: order.customerPhone ?? '',
      type: order.type,
      status: order.status,
      subtotal: order.subtotal.toString(),
      deliveryFee: order.deliveryFee.toString(),
      tax: order.tax.toString(),
      total: order.total.toString(),
      addressId: order.addressId ?? undefined,
      deliveryAddressText: order.deliveryAddressText ?? undefined,
      deliveryDistanceKm: order.deliveryDistanceKm?.toString() ?? undefined,
      tableId: order.tableId ?? undefined,
      tableLabel: order.tableLabel ?? undefined,
      partySize: order.partySize ?? undefined,
      branchId,
      items: lines.map((line) => ({
        orderItemId: '',
        foodId: line.foodId,
        name: line.name,
        unitPrice: line.unitPrice.toString(),
        quantity: line.quantity,
      })),
    };
  }
}