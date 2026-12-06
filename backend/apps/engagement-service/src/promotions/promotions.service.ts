import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client-engagement';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  CreatePromotionDto,
  UpdatePromotionDto,
  PromotionQueryDto,
  PromotionResponse,
} from './dto/promotion.dto.js';

@Injectable()
export class PromotionsService {
  constructor(private readonly prisma: PrismaService) {}

  private toResponse(promotion: any): PromotionResponse {
    return {
      id: promotion.id,
      name: promotion.name,
      description: promotion.description ?? undefined,
      type: promotion.type,
      value: promotion.value,
      code: promotion.code ?? undefined,
      branchId: promotion.branchId ?? undefined,
      startDate: promotion.startDate.toISOString(),
      endDate: promotion.endDate.toISOString(),
      isActive: promotion.isActive,
      usageLimit: promotion.usageLimit ?? undefined,
      usageCount: promotion.usageCount,
      minOrderValue: promotion.minOrderValue ?? undefined,
      maxDiscount: promotion.maxDiscount ?? undefined,
      applicableFoodIds: promotion.applicableFoodIds,
      createdAt: promotion.createdAt.toISOString(),
      updatedAt: promotion.updatedAt.toISOString(),
    };
  }

  async create(dto: CreatePromotionDto): Promise<PromotionResponse> {
    // Validate dates
    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);
    if (startDate >= endDate) {
      throw new BadRequestException('Start date must be before end date');
    }

    // Check code uniqueness if provided
    if (dto.code) {
      const existing = await this.prisma.promotion.findUnique({ where: { code: dto.code } });
      if (existing) {
        throw new BadRequestException('Promo code already exists');
      }
    }

    const promotion = await this.prisma.promotion.create({
      data: {
        name: dto.name,
        description: dto.description,
        type: dto.type,
        value: dto.value,
        code: dto.code,
        branchId: dto.branchId,
        startDate,
        endDate,
        isActive: true,
        usageLimit: dto.usageLimit,
        usageCount: 0,
        minOrderValue: dto.minOrderValue,
        maxDiscount: dto.maxDiscount,
        applicableFoodIds: dto.applicableFoodIds ?? [],
      },
    });

    return this.toResponse(promotion);
  }

  async findAll(query: PromotionQueryDto): Promise<{ data: PromotionResponse[]; meta: any }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.PromotionWhereInput = {};

    if (query.branchId) where.branchId = query.branchId;
    if (query.isActive !== undefined) where.isActive = query.isActive;
    if (query.type) where.type = query.type;
    if (query.search) {
      where.name = { contains: query.search, mode: 'insensitive' };
    }
    if (query.validNow) {
      const now = new Date();
      where.AND = [
        { startDate: { lte: now } },
        { endDate: { gte: now } },
        { isActive: true },
      ];
    }

    const [promotions, total] = await this.prisma.$transaction([
      this.prisma.promotion.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.promotion.count({ where }),
    ]);

    return {
      data: promotions.map(this.toResponse),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string): Promise<PromotionResponse | null> {
    const promotion = await this.prisma.promotion.findUnique({ where: { id } });
    return promotion ? this.toResponse(promotion) : null;
  }

  async findByCode(code: string): Promise<PromotionResponse | null> {
    const promotion = await this.prisma.promotion.findUnique({ where: { code } });
    return promotion ? this.toResponse(promotion) : null;
  }

  async findValidPromotions(branchId: string | null, orderTotal: number, foodIds: string[]): Promise<PromotionResponse[]> {
    const now = new Date();
    const where: Prisma.PromotionWhereInput = {
      isActive: true,
      startDate: { lte: now },
      endDate: { gte: now },
      OR: [
        { branchId: branchId },
        { branchId: null }, // Global promotions
      ],
    };

    const promotions = await this.prisma.promotion.findMany({ where });

    // Filter by minimum order value and applicable foods
    return promotions
      .filter((p) => {
        if (p.minOrderValue && orderTotal < parseFloat(p.minOrderValue)) {
          return false;
        }
        if (p.applicableFoodIds.length > 0) {
          const hasApplicableFood = foodIds.some((id) => p.applicableFoodIds.includes(id));
          if (!hasApplicableFood) return false;
        }
        if (p.usageLimit && p.usageCount >= p.usageLimit) {
          return false;
        }
        return true;
      })
      .map(this.toResponse);
  }

  async update(id: string, dto: UpdatePromotionDto): Promise<PromotionResponse> {
    const promotion = await this.prisma.promotion.findUnique({ where: { id } });
    if (!promotion) {
      throw new NotFoundException('Promotion not found');
    }

    // Validate dates if provided
    if (dto.startDate || dto.endDate) {
      const startDate = dto.startDate ? new Date(dto.startDate) : promotion.startDate;
      const endDate = dto.endDate ? new Date(dto.endDate) : promotion.endDate;
      if (startDate >= endDate) {
        throw new BadRequestException('Start date must be before end date');
      }
    }

    // Check code uniqueness if being changed
    if (dto.code && dto.code !== promotion.code) {
      const existing = await this.prisma.promotion.findUnique({ where: { code: dto.code } });
      if (existing) {
        throw new BadRequestException('Promo code already exists');
      }
    }

    const updated = await this.prisma.promotion.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        type: dto.type,
        value: dto.value,
        code: dto.code,
        branchId: dto.branchId,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        isActive: dto.isActive,
        usageLimit: dto.usageLimit,
        minOrderValue: dto.minOrderValue,
        maxDiscount: dto.maxDiscount,
        applicableFoodIds: dto.applicableFoodIds,
      },
    });

    return this.toResponse(updated);
  }

  async deactivate(id: string): Promise<PromotionResponse> {
    const promotion = await this.prisma.promotion.findUnique({ where: { id } });
    if (!promotion) {
      throw new NotFoundException('Promotion not found');
    }

    const updated = await this.prisma.promotion.update({
      where: { id },
      data: { isActive: false },
    });

    return this.toResponse(updated);
  }

  async activate(id: string): Promise<PromotionResponse> {
    const promotion = await this.prisma.promotion.findUnique({ where: { id } });
    if (!promotion) {
      throw new NotFoundException('Promotion not found');
    }

    const updated = await this.prisma.promotion.update({
      where: { id },
      data: { isActive: true },
    });

    return this.toResponse(updated);
  }

  async delete(id: string): Promise<void> {
    const promotion = await this.prisma.promotion.findUnique({ where: { id } });
    if (!promotion) {
      throw new NotFoundException('Promotion not found');
    }

    // Only allow deletion if never used
    if (promotion.usageCount > 0) {
      throw new BadRequestException('Cannot delete promotion that has been used');
    }

    await this.prisma.promotion.delete({ where: { id } });
  }

  async incrementUsage(id: string): Promise<void> {
    await this.prisma.promotion.update({
      where: { id },
      data: { usageCount: { increment: 1 } },
    });
  }

  async validatePromotion(code: string, branchId: string | null, orderTotal: number, foodIds: string[]): Promise<PromotionResponse | null> {
    const promotion = await this.findByCode(code);
    if (!promotion) return null;

    // Check active
    if (!promotion.isActive) return null;

    // Check date range
    const now = new Date();
    if (new Date(promotion.startDate) > now || new Date(promotion.endDate) < now) {
      return null;
    }

    // Check branch
    if (promotion.branchId && promotion.branchId !== branchId) {
      return null;
    }

    // Check minimum order value
    if (promotion.minOrderValue && orderTotal < parseFloat(promotion.minOrderValue)) {
      return null;
    }

    // Check applicable foods
    if (promotion.applicableFoodIds.length > 0) {
      const hasApplicableFood = foodIds.some((id) => promotion.applicableFoodIds.includes(id));
      if (!hasApplicableFood) return null;
    }

    // Check usage limit
    if (promotion.usageLimit && promotion.usageCount >= promotion.usageLimit) {
      return null;
    }

    return promotion;
  }
}