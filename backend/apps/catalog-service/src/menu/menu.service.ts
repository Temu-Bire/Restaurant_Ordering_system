import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
import { isPrismaError } from '../common/prisma-errors.js';
import { IMAGE_STORAGE, type ImageStorage } from '../image/image-storage.interface.js';
import { CreateMenuItemDto } from './dto/create-menu-item.dto.js';
import { UpdateMenuItemDto } from './dto/update-menu-item.dto.js';
import { UpdateManualAvailabilityDto } from './dto/update-availability.dto.js';
import { UpdateBranchFoodOverrideDto } from './dto/branch-food-override.dto.js';
import { toMenuItemResponse } from './dto/menu-item-response.js';

@Injectable()
export class MenuService {
  private readonly appUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: TransactionalOutbox,
    private readonly config: ConfigService,
    @Inject(IMAGE_STORAGE) private readonly imageStorage: ImageStorage,
  ) {
    this.appUrl = config.get<string>('appUrl') ?? 'http://localhost:3002';
  }

  async findAll({
    page = 1,
    limit = 20,
    categoryId,
    branchId,
    isAvailable,
    search,
  }: {
    page?: number;
    limit?: number;
    categoryId?: string;
    branchId?: string;
    isAvailable?: boolean;
    search?: string;
  }) {
    const skip = (page - 1) * limit;
    const where: any = {};

    if (categoryId) where.categoryId = categoryId;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (isAvailable !== undefined && !branchId) {
      where.isAvailable = isAvailable;
    }

    const [foods, total] = await this.prisma.$transaction([
      this.prisma.food.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { category: true, overrides: branchId ? { where: { branchId } } : false },
      }),
      this.prisma.food.count({ where }),
    ]);

    const results = foods.map((food) => {
      const override = branchId ? food.overrides?.[0] : null;
      return toMenuItemResponse(food, this.appUrl, override
        ? {
            price: override.price?.toNumber?.() ?? undefined,
            isManuallyAvailable: override.isManuallyAvailable,
            isStockOut: override.isStockOut,
          }
        : null);
    });

    let filtered = results;
    if (branchId && isAvailable !== undefined) {
      filtered = results.filter((item) => item.isAvailable === isAvailable);
    }

    return {
      data: filtered,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: string, branchId?: string) {
    const food = await this.prisma.food.findUnique({
      where: { id },
      include: {
        category: true,
        overrides: branchId ? { where: { branchId } } : false,
      },
    });
    if (!food) throw new NotFoundException('Menu item not found');

    const override = branchId ? food.overrides?.[0] : null;
    return toMenuItemResponse(food, this.appUrl, override
      ? {
          price: override.price?.toNumber?.() ?? undefined,
          isManuallyAvailable: override.isManuallyAvailable,
          isStockOut: override.isStockOut,
        }
      : null);
  }

  async create(
    dto: CreateMenuItemDto,
    actorId: string,
    branchId?: string | null,
  ) {
    try {
      const food = await this.prisma.food.create({
        data: {
          name: dto.name,
          description: dto.description,
          price: dto.price,
          categoryId: dto.categoryId,
          isAvailable: true,
          imagePath: dto.imageUrl,
        },
        include: { category: true },
      });

      if (branchId) {
        await this.prisma.branchFoodOverride.create({
          data: {
            foodId: food.id,
            branchId,
            price: dto.price,
            isManuallyAvailable: true,
            isStockOut: false,
          },
        });
      }

      await this.outbox.save({
        type: EVENT_NAMES.MENU_ITEM_CREATED,
        version: 1,
        data: {
          foodId: food.id,
          name: food.name,
          description: food.description,
          price: food.price.toString(),
          imagePath: food.imagePath,
          isAvailable: food.isAvailable,
          categoryId: food.categoryId,
          branchId: branchId ?? null,
        },
        occurredAt: new Date().toISOString(),
        correlationId: actorId,
        branchId: branchId ?? null,
      });

      return toMenuItemResponse(food, this.appUrl);
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException('A menu item with this name already exists');
      }
      if (isPrismaError(error, 'P2003')) {
        throw new BadRequestException('Category not found');
      }
      throw error;
    }
  }

  async update(
    id: string,
    dto: UpdateMenuItemDto,
    actorId: string,
    branchId?: string | null,
  ) {
    const existing = await this.prisma.food.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Menu item not found');

    try {
      const food = await this.prisma.food.update({
        where: { id },
        data: {
          ...(dto.name !== undefined && { name: dto.name }),
          ...(dto.description !== undefined && { description: dto.description }),
          ...(dto.price !== undefined && { price: dto.price }),
          ...(dto.categoryId !== undefined && { categoryId: dto.categoryId }),
          ...(dto.imageUrl !== undefined && { imagePath: dto.imageUrl }),
        },
        include: { category: true },
      });

      if (branchId && dto.price !== undefined) {
        await this.prisma.branchFoodOverride.upsert({
          where: { foodId_branchId: { foodId: id, branchId } },
          update: { price: dto.price },
          create: {
            foodId: id,
            branchId,
            price: dto.price,
            isManuallyAvailable: true,
            isStockOut: false,
          },
        });
      }

      await this.outbox.save({
        type: EVENT_NAMES.MENU_ITEM_UPDATED,
        version: 1,
        data: {
          foodId: food.id,
          ...(dto.name !== undefined && { name: dto.name }),
          ...(dto.description !== undefined && { description: dto.description }),
          ...(dto.price !== undefined && { price: food.price.toString() }),
          ...(dto.categoryId !== undefined && { categoryId: dto.categoryId }),
          branchId: branchId ?? null,
        },
        occurredAt: new Date().toISOString(),
        correlationId: actorId,
        branchId: branchId ?? null,
      });

      return toMenuItemResponse(food, this.appUrl);
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException('A menu item with this name already exists');
      }
      if (isPrismaError(error, 'P2025')) {
        throw new NotFoundException('Menu item not found');
      }
      throw error;
    }
  }

  async remove(id: string, actorId: string) {
    const existing = await this.prisma.food.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Menu item not found');

    try {
      await this.prisma.food.delete({ where: { id } });
      if (existing.imagePath) {
        await this.imageStorage.delete(existing.imagePath).catch(() => undefined);
      }

      await this.outbox.save({
        type: EVENT_NAMES.MENU_ITEM_DELETED,
        version: 1,
        data: { foodId: id, branchId: null },
        occurredAt: new Date().toISOString(),
        correlationId: actorId,
        branchId: null,
      });
    } catch (error) {
      if (isPrismaError(error, 'P2025')) {
        throw new NotFoundException('Menu item not found');
      }
      throw error;
    }
  }

  async setManualAvailability(
    id: string,
    branchId: string | null,
    dto: UpdateManualAvailabilityDto,
    actorId: string,
  ) {
    let existing = await this.prisma.food.findUnique({ where: { id }, include: { category: true } });
    if (!existing) throw new NotFoundException('Menu item not found');

    let override: any;
    if (branchId) {
      override = await this.prisma.branchFoodOverride.upsert({
        where: { foodId_branchId: { foodId: id, branchId } },
        update: { isManuallyAvailable: dto.isManuallyAvailable },
        create: {
          foodId: id,
          branchId,
          price: existing.price,
          isManuallyAvailable: dto.isManuallyAvailable,
          isStockOut: false,
        },
      });
    } else {
      let existingFood = await this.prisma.food.update({
        where: { id },
        data: { isAvailable: dto.isManuallyAvailable },
        include: { category: true },
      });
      override = {
        price: existingFood.price.toNumber(),
        isManuallyAvailable: dto.isManuallyAvailable,
        isStockOut: false,
      };
      existing = existingFood;
    }

    await this.outbox.save({
      type: EVENT_NAMES.MENU_ITEM_AVAILABILITY_CHANGED,
      version: 1,
      data: {
        foodId: id,
        isAvailable: dto.isManuallyAvailable,
        branchId: branchId ?? null,
      },
      occurredAt: new Date().toISOString(),
      correlationId: actorId,
      branchId: branchId ?? null,
    });

    return toMenuItemResponse(existing, this.appUrl, override
      ? {
          price: override.price,
          isManuallyAvailable: override.isManuallyAvailable,
          isStockOut: override.isStockOut,
        }
      : null);
  }

  async setBranchOverride(
    foodId: string,
    branchId: string,
    dto: UpdateBranchFoodOverrideDto,
    actorId: string,
  ) {
    const food = await this.prisma.food.findUnique({ where: { id: foodId } });
    if (!food) throw new NotFoundException('Menu item not found');

    const branch = await this.prisma.branch.findUnique({ where: { id: branchId } });
    if (!branch) throw new NotFoundException('Branch not found');

    const override = await this.prisma.branchFoodOverride.upsert({
      where: { foodId_branchId: { foodId, branchId } },
      update: {
        ...(dto.price !== undefined && { price: dto.price }),
        ...(dto.isManuallyAvailable !== undefined && {
          isManuallyAvailable: dto.isManuallyAvailable,
        }),
      },
      create: {
        foodId,
        branchId,
        price: dto.price ?? food.price,
        isManuallyAvailable: dto.isManuallyAvailable ?? true,
        isStockOut: false,
      },
    });

    await this.outbox.save({
      type: EVENT_NAMES.MENU_ITEM_UPDATED,
      version: 1,
      data: {
        foodId,
        ...(dto.price !== undefined && { price: dto.price.toString() }),
        ...(dto.isManuallyAvailable !== undefined && {
          isManuallyAvailable: dto.isManuallyAvailable,
        }),
        branchId,
      },
      occurredAt: new Date().toISOString(),
      correlationId: actorId,
      branchId,
    });

    const foodWithCategory = await this.prisma.food.findUnique({
      where: { id: foodId },
      include: { category: true },
    });

    return toMenuItemResponse(foodWithCategory!, this.appUrl, {
      price: override.price?.toNumber?.() ?? undefined,
      isManuallyAvailable: override.isManuallyAvailable,
      isStockOut: override.isStockOut,
    });
  }

  async handleStockItemOut(data: any, actorId: string = 'system') {
    const { ingredientId, branchId } = data;
    const override = await this.prisma.branchFoodOverride.findUnique({
      where: { foodId_branchId: { foodId: ingredientId, branchId } },
    });

    if (override) {
      await this.prisma.branchFoodOverride.update({
        where: { foodId_branchId: { foodId: ingredientId, branchId } },
        data: { isStockOut: true },
      });
    } else {
      await this.prisma.branchFoodOverride.create({
        data: {
          foodId: ingredientId,
          branchId,
          price: null,
          isManuallyAvailable: true,
          isStockOut: true,
        },
      });
    }
  }

  async handleStockItemRestored(data: any, actorId: string = 'system') {
    const { ingredientId, branchId } = data;
    const override = await this.prisma.branchFoodOverride.findUnique({
      where: { foodId_branchId: { foodId: ingredientId, branchId } },
    });

    if (override) {
      await this.prisma.branchFoodOverride.update({
        where: { foodId_branchId: { foodId: ingredientId, branchId } },
        data: { isStockOut: false },
      });
    }
  }

  async uploadImage(id: string, file: any, actorId: string) {
    const existing = await this.prisma.food.findUnique({
      where: { id },
      select: { imagePath: true },
    });
    if (!existing) throw new NotFoundException('Menu item not found');

    const imagePath = await this.imageStorage.upload(file);
    if (existing.imagePath) {
      await this.imageStorage.delete(existing.imagePath).catch(() => undefined);
    }

    const food = await this.prisma.food.update({
      where: { id },
      data: { imagePath },
      include: { category: true },
    });

    return toMenuItemResponse(food, this.appUrl);
  }
}