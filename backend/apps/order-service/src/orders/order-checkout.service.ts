import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client-order';
import { OrderStatus, OrderType } from '@prisma/client-order';
import { PrismaService } from '../prisma/prisma.service.js';
import { CatalogClient } from '../clients/catalog-client.js';
import { IdentityClient } from '../clients/identity-client.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { EVENT_NAMES, OrderPlacedPayload } from '@app/contracts/events.js';
import { mergeItems, calculatePrepTimeMinutes } from './helpers/order-items.helper.js';
import { toOrderResponse, orderInclude, OrderResponse } from './dto/order-response.js';
import { CreateOrderDto } from './dto/create-order.dto.js';

const AUTO_CANCEL_WINDOW_MS = 15 * 60 * 1000;

export interface CreateOrderContext {
  customerId: string | null;
  dto: CreateOrderDto;
  correlationId: string;
  authorization?: string;
  actorRole?: string;
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 100) / 100;
}

@Injectable()
export class OrderCheckoutService {
  private readonly logger = new Logger(OrderCheckoutService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogClient,
    private readonly identity: IdentityClient,
    private readonly outbox: TransactionalOutbox,
  ) {}

  async create(ctx: CreateOrderContext): Promise<OrderResponse> {
    const { customerId, dto, correlationId, authorization } = ctx;

    if (ctx.actorRole === 'WAITER' && dto.type === OrderType.DELIVERY) {
      throw new ForbiddenException('Waiters can only create dine-in and takeaway orders');
    }

    const settings = await this.catalog.getSettings();
    const typeEnabled =
      dto.type === OrderType.DINE_IN
        ? settings.dineInEnabled
        : dto.type === OrderType.TAKEAWAY
          ? settings.takeawayEnabled
          : settings.deliveryEnabled;
    if (!typeEnabled) {
      throw new BadRequestException('That order type is not available');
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
      const price = await this.catalog.getFoodPrice(item.foodId);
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
    let autoReservationId: string | null = null;

    if (dto.type === OrderType.DINE_IN) {
      if (dto.reservationId) {
        const reservation = await this.catalog.getReservation(
          dto.reservationId,
          authorization,
        );
        if (!reservation) {
          throw new BadRequestException('Reservation not found');
        }
        if (reservation.status === 'cancelled') {
          throw new BadRequestException('Reservation is cancelled');
        }
        tableId = reservation.tableId;
        tableLabel = reservation.tableName ?? reservation.tableId;
        partySize = dto.partySize ?? reservation.partySize ?? 2;
      } else if (dto.tableId) {
        partySize = dto.partySize ?? 2;
        const table = await this.catalog.getTable(dto.tableId);
        if (table && partySize > table.seats) {
          throw new BadRequestException(
            `Party size (${partySize}) exceeds table capacity (${table.seats} seats)`,
          );
        }
        tableId = dto.tableId!;
        tableLabel = table?.name ?? dto.tableId!;
      } else {
        // Spec §5.4: pick the smallest suitable free table and record a reservation.
        partySize = dto.partySize ?? 2;
        const durationMinutes = 120;
        const nowIso = new Date().toISOString();
        const available = await this.catalog.getAvailableTables(partySize, nowIso, durationMinutes);
        const chosen = available?.[0];
        if (!chosen) {
          throw new BadRequestException(`No suitable free table is available for a party of ${partySize}`);
        }
        const reservation = await this.catalog.createReservation(
          {
            tableId: chosen.id,
            partySize,
            reservationAt: nowIso,
            durationMinutes,
            customerName: dto.customerName?.trim() || undefined,
            customerPhone: dto.customerPhone?.trim() || undefined,
            customerId: customerId ?? undefined,
          },
          authorization,
        );
        autoReservationId = reservation.id;
        tableId = reservation.tableId;
        tableLabel = reservation.tableName ?? chosen.name ?? reservation.tableId;
      }
      if (partySize < 1) {
        throw new BadRequestException('Please specify a valid party size for dine-in');
      }
      heldUntil = new Date(Date.now() + AUTO_CANCEL_WINDOW_MS);
    } else if (dto.type === OrderType.TAKEAWAY) {
      pickupInstructions =
        dto.pickupInstructions?.trim() ||
        'Please show your order ID at the restaurant takeaway counter.';
    } else if (dto.type === OrderType.DELIVERY) {
      let latitude: number | null = dto.latitude ?? null;
      let longitude: number | null = dto.longitude ?? null;

      if (dto.addressId) {
        if (!customerId) {
          throw new BadRequestException(
            'A customer account is required to use a saved delivery address',
          );
        }
        const address = await this.identity.getAddress(
          dto.addressId,
          customerId,
          authorization,
        );
        if (!address) {
          throw new BadRequestException('Selected delivery address was not found or does not belong to you');
        }
        addressId = address.id;
        latitude = address.latitude;
        longitude = address.longitude;
        deliveryAddressText = `${address.recipientName} (${address.phone}) - ${address.building ? address.building + ', ' : ''}${address.street}, ${address.area}, ${address.city}${address.landmark ? ' (Near ' + address.landmark + ')' : ''}`;
      } else if (dto.deliveryAddressText?.trim()) {
        deliveryAddressText = dto.deliveryAddressText.trim();
      }

      if (!addressId && latitude == null && !deliveryAddressText) {
        throw new BadRequestException('A delivery address is required for delivery orders');
      }

      if (latitude != null && longitude != null) {
        const restLat = settings.restaurantLat ?? 9.005401;
        const restLng = settings.restaurantLng ?? 38.763611;
        const distanceKm = haversineKm(restLat, restLng, latitude, longitude);
        const quote = await this.catalog.getDeliveryQuote(distanceKm, subtotal.toNumber());
        if (!quote.eligible) {
          throw new BadRequestException(
            (quote as any).reason ?? 'Delivery is not available for this address',
          );
        }
        deliveryDistanceKm = new Prisma.Decimal(distanceKm);
        deliveryFee = new Prisma.Decimal(quote.deliveryFee);
      } else {
        deliveryFee = new Prisma.Decimal(settings.deliveryFee);
        if (amountBelowMinimum(subtotal, settings.minDeliveryOrderAmount)) {
          throw new BadRequestException(
            `Minimum order amount for delivery is ${settings.minDeliveryOrderAmount} ETB.`,
          );
        }
      }
    }

    const total = subtotal.add(deliveryFee).add(tax).toDecimalPlaces(2);
    const prepTimeMinutes = calculatePrepTimeMinutes(
      merged.reduce((acc, curr) => acc + curr.quantity, 0),
    );

    const reserved: { foodId: string; quantity: number }[] = [];
    try {
      for (const line of lines) {
        await this.catalog.reserveQuantity(line.foodId, line.quantity);
        reserved.push({ foodId: line.foodId, quantity: line.quantity });
      }
    } catch (error) {
      await this.releaseReserved(reserved);
      if (autoReservationId) {
        await this.catalog.cancelReservation(autoReservationId, authorization);
      }
      throw error;
    }

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const order = await tx.order.create({
          data: {
            idempotencyKey: dto.idempotencyKey ?? undefined,
            customerId,
            customerName: dto.customerName?.trim() || 'Customer',
            customerPhone: dto.customerPhone?.trim() || undefined,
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
            data: this.buildOrderPlacedPayload(order, lines, correlationId),
            occurredAt: new Date().toISOString(),
            correlationId,
          },
          tx,
        );

        // Emit payment.requested immediately so the payment service can
        // create the order snapshot and initiate the payment record before
        // the customer reaches the checkout page. Without this the payment
        // service has no record when the customer calls verify.
        await this.outbox.save(
          {
            type: EVENT_NAMES.PAYMENT_REQUESTED,
            version: 1,
            data: {
              orderId: order.id,
              orderNumber: order.number,
              customerId: order.customerId ?? '',
              customerName: order.customerName,
              amount: order.total.toString(),
              currency: 'ETB',
              method: 'MOBILE',
              requestedAt: new Date().toISOString(),
            },
            occurredAt: new Date().toISOString(),
            correlationId,
          },
          tx,
        );

        return order;
      });

      return toOrderResponse(result);
    } catch (error) {
      await this.releaseReserved(reserved);
      if (autoReservationId) {
        await this.catalog.cancelReservation(autoReservationId, authorization);
      }
      throw error;
    }
  }

  private async releaseReserved(
    reserved: { foodId: string; quantity: number }[],
  ) {
    const released = new Set<string>();
    for (const item of reserved) {
      if (released.has(item.foodId)) continue;
      released.add(item.foodId);
      await this.catalog.releaseQuantity(item.foodId, item.quantity);
    }
  }

  private buildOrderPlacedPayload(
    order: any,
    lines: any[],
    correlationId: string,
  ): OrderPlacedPayload {
    return {
      orderId: order.id,
      orderNumber: order.number,
      customerId: order.customerId ?? '',
      customerName: order.customerName,
      customerPhone: order.customerPhone ?? '',
      placedAt: (order.createdAt ?? new Date()).toISOString(),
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
      items: lines.map((line, index) => ({
        orderItemId: order.items?.[index]?.id ?? '',
        foodId: line.foodId,
        name: line.name,
        unitPrice: line.unitPrice.toString(),
        quantity: line.quantity,
      })),
    };
  }
}

function amountBelowMinimum(subtotal: Prisma.Decimal, minimum?: number): boolean {
  if (minimum === undefined) return false;
  return subtotal.toNumber() < minimum;
}
