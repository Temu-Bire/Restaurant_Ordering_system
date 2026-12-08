import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  CreateDeliveryTierDto,
  UpdateDeliveryConfigDto,
  UpdateDeliveryTierDto,
} from './dto/delivery.dto.js';

const DEFAULT_BRANCH_ID = 'default';

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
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

const toConfigResponse = (cfg: any) => ({
  branchId: cfg.branchId,
  deliveryEnabled: cfg.deliveryEnabled,
  restaurantAddress: cfg.restaurantAddress,
  restaurantLat: Number(cfg.restaurantLat ?? 9.005401),
  restaurantLng: Number(cfg.restaurantLng ?? 38.763611),
  maxDeliveryDistanceKm: Number(cfg.maxDeliveryDistanceKm),
  minDeliveryOrderAmount: Number(cfg.minDeliveryOrderAmount),
});

const toTierResponse = (tier: any) => ({
  id: tier.id,
  branchId: tier.branchId,
  minDistance: Number(tier.minDistance),
  maxDistance: Number(tier.maxDistance),
  fee: Number(tier.fee),
});

@Injectable()
export class DeliveryService {
  constructor(private readonly prisma: PrismaService) {}

  async getConfig(branchId?: string) {
    const resolvedBranchId = branchId || DEFAULT_BRANCH_ID;
    const config = await this.prisma.deliveryConfig.upsert({
      where: { branchId: resolvedBranchId },
      update: {},
      create: {
        branchId: resolvedBranchId,
        deliveryEnabled: true,
        restaurantAddress: 'Bole, Addis Ababa',
        restaurantLat: 9.005401,
        restaurantLng: 38.763611,
        maxDeliveryDistanceKm: 15,
        minDeliveryOrderAmount: 0,
      },
    });
    return toConfigResponse(config);
  }

  async updateConfig(branchId: string | undefined, dto: UpdateDeliveryConfigDto) {
    const resolvedBranchId = branchId || DEFAULT_BRANCH_ID;
    await this.getConfig(resolvedBranchId);

    const updated = await this.prisma.deliveryConfig.update({
      where: { branchId: resolvedBranchId },
      data: {
        ...(dto.deliveryEnabled !== undefined && {
          deliveryEnabled: dto.deliveryEnabled,
        }),
        ...(dto.restaurantAddress !== undefined && {
          restaurantAddress: dto.restaurantAddress.trim(),
        }),
        ...(dto.restaurantLat !== undefined && {
          restaurantLat: dto.restaurantLat,
        }),
        ...(dto.restaurantLng !== undefined && {
          restaurantLng: dto.restaurantLng,
        }),
        ...(dto.maxDeliveryDistanceKm !== undefined && {
          maxDeliveryDistanceKm: dto.maxDeliveryDistanceKm,
        }),
        ...(dto.minDeliveryOrderAmount !== undefined && {
          minDeliveryOrderAmount: dto.minDeliveryOrderAmount,
        }),
      },
    });

    return toConfigResponse(updated);
  }

  async getTiers(branchId?: string) {
    const resolvedBranchId = branchId || DEFAULT_BRANCH_ID;
    const tiers = await this.prisma.deliveryTier.findMany({
      where: { branchId: resolvedBranchId },
      orderBy: [{ minDistance: 'asc' }],
    });
    return tiers.map(toTierResponse);
  }

  async createTier(branchId: string | undefined, dto: CreateDeliveryTierDto) {
    if (dto.minDistance >= dto.maxDistance) {
      throw new BadRequestException(
        'minDistance must be less than maxDistance',
      );
    }
    const resolvedBranchId = branchId || DEFAULT_BRANCH_ID;
    const tier = await this.prisma.deliveryTier.create({
      data: {
        branchId: resolvedBranchId,
        minDistance: dto.minDistance,
        maxDistance: dto.maxDistance,
        fee: dto.fee,
      },
    });
    return toTierResponse(tier);
  }

  async updateTier(
    id: string,
    dto: UpdateDeliveryTierDto,
    branchId?: string,
  ) {
    const existing = await this.prisma.deliveryTier.findFirst({
      where: { id, ...(branchId ? { branchId } : {}) },
    });
    if (!existing) throw new NotFoundException('Delivery tier not found');

    const minDist = dto.minDistance ?? Number(existing.minDistance);
    const maxDist = dto.maxDistance ?? Number(existing.maxDistance);
    if (minDist >= maxDist) {
      throw new BadRequestException(
        'minDistance must be less than maxDistance',
      );
    }

    const updated = await this.prisma.deliveryTier.update({
      where: { id },
      data: {
        ...(dto.minDistance !== undefined && { minDistance: dto.minDistance }),
        ...(dto.maxDistance !== undefined && { maxDistance: dto.maxDistance }),
        ...(dto.fee !== undefined && { fee: dto.fee }),
      },
    });
    return toTierResponse(updated);
  }

  async deleteTier(id: string, branchId?: string) {
    const existing = await this.prisma.deliveryTier.findFirst({
      where: { id, ...(branchId ? { branchId } : {}) },
    });
    if (!existing) throw new NotFoundException('Delivery tier not found');
    await this.prisma.deliveryTier.delete({ where: { id } });
  }

  async calculateQuote(params: {
    latitude: number;
    longitude: number;
    subtotal?: number;
    branchId?: string;
  }) {
    const config = await this.getConfig(params.branchId);
    const distanceKm = haversineKm(
      config.restaurantLat,
      config.restaurantLng,
      params.latitude,
      params.longitude,
    );

    const subtotal = params.subtotal ?? 0;
    const minOrderMet = subtotal >= config.minDeliveryOrderAmount;

    if (!config.deliveryEnabled) {
      return {
        eligible: false,
        distanceKm,
        fee: 0,
        minOrderMet,
        minOrderAmount: config.minDeliveryOrderAmount,
        maxDistanceKm: config.maxDeliveryDistanceKm,
        message: 'Delivery is currently disabled for this branch.',
      };
    }

    if (distanceKm > config.maxDeliveryDistanceKm) {
      return {
        eligible: false,
        distanceKm,
        fee: 0,
        minOrderMet,
        minOrderAmount: config.minDeliveryOrderAmount,
        maxDistanceKm: config.maxDeliveryDistanceKm,
        message: `Address is ${distanceKm} km away, beyond the ${config.maxDeliveryDistanceKm} km delivery radius.`,
      };
    }

    if (!minOrderMet && params.subtotal !== undefined) {
      return {
        eligible: false,
        distanceKm,
        fee: 0,
        minOrderMet: false,
        minOrderAmount: config.minDeliveryOrderAmount,
        maxDistanceKm: config.maxDeliveryDistanceKm,
        message: `Minimum order amount for delivery is ${config.minDeliveryOrderAmount} ETB.`,
      };
    }

    const tiers = await this.getTiers(params.branchId);
    const matched = tiers.find(
      (t) => distanceKm >= t.minDistance && distanceKm <= t.maxDistance,
    );
    const fallbackTier = tiers[tiers.length - 1];
    const fee = matched ? matched.fee : fallbackTier ? fallbackTier.fee : 50;

    return {
      eligible: true,
      distanceKm,
      fee,
      minOrderMet: true,
      minOrderAmount: config.minDeliveryOrderAmount,
      maxDistanceKm: config.maxDeliveryDistanceKm,
    };
  }
}
