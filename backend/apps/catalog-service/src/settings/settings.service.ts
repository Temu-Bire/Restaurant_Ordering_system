import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
import { UpdateSettingsDto } from './dto/update-settings.dto.js';

const money = (value: any) => (value != null ? Number(value) : value);

export const toSettingsResponse = (settings: any) => {
  const orderTypes = [
    settings.dineInEnabled ? 'DINE_IN' : null,
    settings.takeawayEnabled ? 'TAKEAWAY' : null,
    settings.deliveryEnabled ? 'DELIVERY' : null,
  ].flatMap((type) => (type ? [type] : []));

  return {
    name: settings.name,
    phone: settings.phone,
    address: settings.address,
    currency: settings.currency,
    taxRate: money(settings.taxRate),
    orderTypes,
    deliveryFee: money(settings.deliveryFee),
    paymentMethods: ['MOBILE'],
    lowStockMinimum: money(settings.lowStockMinimum),
    maxDeliveryDistanceKm: money(settings.maxDeliveryDistanceKm),
    minDeliveryOrderAmount: money(settings.minDeliveryOrderAmount),
    restaurantLat: money(settings.restaurantLat),
    restaurantLng: money(settings.restaurantLng),
    deliveryEnabled: settings.deliveryEnabled,
    dineInEnabled: settings.dineInEnabled,
    takeawayEnabled: settings.takeawayEnabled,
  };
};

@Injectable()
export class SettingsService {
  private cachedSettings: ReturnType<typeof toSettingsResponse> | null = null;
  private cacheExpiresAt = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: TransactionalOutbox,
  ) {}

  private async getRow() {
    return this.prisma.settings.upsert({
      where: { id: 'default' },
      update: {},
      create: { id: 'default' },
    });
  }

  async get(actorId: string) {
    const now = Date.now();
    if (this.cachedSettings && this.cacheExpiresAt > now) {
      return this.cachedSettings;
    }

    const settings = await this.getRow();
    const mapped = toSettingsResponse(settings);
    this.cachedSettings = mapped;
    this.cacheExpiresAt = now + 60_000;
    return mapped;
  }

  async getDeliveryQuote(distanceKm?: number, amount?: number) {
    const settings = await this.getRow();
    const maxDistanceKm = money(settings.maxDeliveryDistanceKm);
    const minOrderAmount = money(settings.minDeliveryOrderAmount);
    const deliveryFee = money(settings.deliveryFee);

    if (!settings.deliveryEnabled) {
      return {
        eligible: false,
        reason: 'Delivery is disabled',
        deliveryFee: 0,
        distanceKm: distanceKm ?? null,
        amount: amount ?? null,
        maxDeliveryDistanceKm: maxDistanceKm,
        minDeliveryOrderAmount: minOrderAmount,
      };
    }
    if (distanceKm !== undefined && distanceKm > maxDistanceKm) {
      return {
        eligible: false,
        reason: `Distance exceeds maximum delivery distance of ${maxDistanceKm} km`,
        deliveryFee: 0,
        distanceKm,
        amount: amount ?? null,
        maxDeliveryDistanceKm: maxDistanceKm,
        minDeliveryOrderAmount: minOrderAmount,
      };
    }
    if (amount !== undefined && amount < minOrderAmount) {
      return {
        eligible: false,
        reason: `Order amount is below the minimum of ${minOrderAmount}`,
        deliveryFee: 0,
        distanceKm: distanceKm ?? null,
        amount,
        maxDeliveryDistanceKm: maxDistanceKm,
        minDeliveryOrderAmount: minOrderAmount,
      };
    }

    return {
      eligible: true,
      deliveryFee,
      distanceKm: distanceKm ?? null,
      amount: amount ?? null,
      maxDeliveryDistanceKm: maxDistanceKm,
      minDeliveryOrderAmount: minOrderAmount,
    };
  }

  async update(dto: UpdateSettingsDto, actorId: string) {
    this.cachedSettings = null;
    this.cacheExpiresAt = 0;

    if (dto.orderTypes && dto.orderTypes.length === 0) {
      throw new BadRequestException('Enable at least one order type');
    }

    const current = await this.getRow();
    const orderTypes = dto.orderTypes as string[] | undefined;

    const settings = await this.prisma.settings.update({
      where: { id: current.id },
      data: {
        name: dto.name?.trim(),
        phone: dto.phone?.trim(),
        address: dto.address?.trim(),
        currency: dto.currency,
        taxRate: dto.taxRate,
        deliveryFee: dto.deliveryFee,
        dineInEnabled: orderTypes?.includes('DINE_IN'),
        takeawayEnabled: orderTypes?.includes('TAKEAWAY'),
        deliveryEnabled: orderTypes?.includes('DELIVERY'),
        cashEnabled: false,
        cardEnabled: false,
        mobileEnabled: true,
      },
    });

    await this.outbox.save({
      type: EVENT_NAMES.SETTINGS_CHANGED,
      version: 1,
      data: {
        key: 'global',
        value: dto,
        branchId: null,
      },
      occurredAt: new Date().toISOString(),
      correlationId: actorId,
      branchId: null,
    });

    return toSettingsResponse(settings);
  }
}
