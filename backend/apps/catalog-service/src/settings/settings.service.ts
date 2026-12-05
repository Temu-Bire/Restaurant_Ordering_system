import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
import { isPrismaError } from '../common/prisma-errors.js';
import { UpdateSettingsDto } from './dto/update-settings.dto.js';
import { UpdateBranchSettingsDto } from './dto/branch-settings.dto.js';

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
  };
};

export const toBranchSettingsResponse = (settings: any) => ({
  id: settings.id,
  branchId: settings.branchId,
  taxRate: money(settings.taxRate),
  deliveryFee: money(settings.deliveryFee),
  cashEnabled: settings.cashEnabled,
  cardEnabled: settings.cardEnabled,
  mobileEnabled: settings.mobileEnabled,
  updatedAt: settings.updatedAt,
});

@Injectable()
export class SettingsService {
  private cachedSettings: ReturnType<typeof toSettingsResponse> | null = null;
  private cacheExpiresAt = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: TransactionalOutbox,
  ) {}

  async get(actorId: string) {
    const now = Date.now();
    if (this.cachedSettings && this.cacheExpiresAt > now) {
      return this.cachedSettings;
    }

    const settings = await this.prisma.settings.upsert({
      where: { id: 'default' },
      update: {},
      create: { id: 'default' },
    });
    const mapped = toSettingsResponse(settings);
    this.cachedSettings = mapped;
    this.cacheExpiresAt = now + 60_000;
    return mapped;
  }

  async update(dto: UpdateSettingsDto, actorId: string) {
    this.cachedSettings = null;
    this.cacheExpiresAt = 0;

    if (dto.orderTypes && dto.orderTypes.length === 0) {
      throw new BadRequestException('Enable at least one order type');
    }

    const current = await this.prisma.settings.upsert({
      where: { id: 'default' },
      update: {},
      create: { id: 'default' },
    });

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

  async getBranchSettings(branchId: string) {
    const settings = await this.prisma.branchSettings.findUnique({
      where: { branchId },
    });
    if (!settings) throw new NotFoundException('Branch settings not found');
    return toBranchSettingsResponse(settings);
  }

  async updateBranchSettings(
    branchId: string,
    dto: UpdateBranchSettingsDto,
    actorId: string,
  ) {
    const branch = await this.prisma.branch.findUnique({ where: { id: branchId } });
    if (!branch) throw new NotFoundException('Branch not found');

    const current = await this.prisma.branchSettings.upsert({
      where: { branchId },
      update: {},
      create: {
        branchId,
        taxRate: 15,
        deliveryFee: 50,
      },
    });

    const settings = await this.prisma.branchSettings.update({
      where: { id: current.id },
      data: {
        ...(dto.taxRate !== undefined && { taxRate: dto.taxRate }),
        ...(dto.deliveryFee !== undefined && { deliveryFee: dto.deliveryFee }),
        ...(dto.cashEnabled !== undefined && { cashEnabled: dto.cashEnabled }),
        ...(dto.cardEnabled !== undefined && { cardEnabled: dto.cardEnabled }),
        ...(dto.mobileEnabled !== undefined && { mobileEnabled: dto.mobileEnabled }),
      },
    });

    await this.outbox.save({
      type: EVENT_NAMES.SETTINGS_CHANGED,
      version: 1,
      data: {
        key: 'branch',
        value: dto,
        branchId,
      },
      occurredAt: new Date().toISOString(),
      correlationId: actorId,
      branchId,
    });

    return toBranchSettingsResponse(settings);
  }
}