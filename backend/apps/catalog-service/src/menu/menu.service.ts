import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client-catalog';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
import { isPrismaError } from '../common/prisma-errors.js';
import { IMAGE_STORAGE, type ImageStorage } from '../image/image-storage.interface.js';
import { CreateMenuItemDto } from './dto/create-menu-item.dto.js';
import { DeductStockDto, RestoreStockDto } from './dto/deduct-stock.dto.js';
import { UpdateMenuItemDto } from './dto/update-menu-item.dto.js';
import { UpdateManualAvailabilityDto } from './dto/update-availability.dto.js';
import { toMenuItemResponse } from './dto/menu-item-response.js';
import { MenuCacheService } from '../cache/menu-cache.service.js';
import { StockMovementType } from '@prisma/client-catalog';

const MENU_CACHE_TTL_SECONDS = 30;

@Injectable()
export class MenuService {
  private readonly appUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: TransactionalOutbox,
    private readonly config: ConfigService,
    @Inject(IMAGE_STORAGE) private readonly imageStorage: ImageStorage,
    @Optional() private readonly cache?: MenuCacheService,
  ) {
    this.appUrl = config.get<string>('appUrl') ?? 'http://localhost:3012';
  }

  private async invalidateMenuCache() {
    try {
      await this.cache?.invalidatePattern('menu:*');
    } catch {
      // cache invalidation must never fail the mutation
    }
  }

  async findAll({
    page = 1,
    limit = 20,
    categoryId,
    isAvailable,
    search,
  }: {
    page?: number;
    limit?: number;
    categoryId?: string;
    isAvailable?: boolean;
    search?: string;
  }) {
    const cacheKey = `menu:list:${page}:${limit}:${categoryId ?? ''}:${isAvailable ?? ''}:${search ?? ''}`;
    const cached = await this.cache?.get<any>(cacheKey);
    if (cached) return cached;

    const skip = (page - 1) * limit;
    const where: any = {};

    if (categoryId) where.categoryId = categoryId;
    if (isAvailable !== undefined) where.isAvailable = isAvailable;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [foods, total] = await this.prisma.$transaction([
      this.prisma.food.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { category: true },
      }),
      this.prisma.food.count({ where }),
    ]);

    const result = {
      data: foods.map((food) => toMenuItemResponse(food, this.appUrl)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
    await this.cache?.set(cacheKey, result, MENU_CACHE_TTL_SECONDS);
    return result;
  }

  async findOne(id: string) {
    const cacheKey = `menu:item:${id}`;
    const cached = await this.cache?.get<any>(cacheKey);
    if (cached) return cached;

    const food = await this.prisma.food.findUnique({
      where: { id },
      include: { category: true },
    });
    if (!food) throw new NotFoundException('Menu item not found');
    const result = toMenuItemResponse(food, this.appUrl);
    await this.cache?.set(cacheKey, result, MENU_CACHE_TTL_SECONDS);
    return result;
  }

  async create(dto: CreateMenuItemDto, actorId: string) {
    try {
      const food = await this.prisma.food.create({
        data: {
          name: dto.name,
          description: dto.description,
          price: dto.price,
          categoryId: dto.categoryId,
          isAvailable: dto.isAvailable ?? true,
          availableQuantity:
            dto.availableQuantity === undefined ? null : dto.availableQuantity,
          fulfillmentType: dto.fulfillmentType ?? 'PREPARED',
          imagePath: dto.imageUrl,
        },
        include: { category: true },
      });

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
          fulfillmentType: food.fulfillmentType,
        },
        occurredAt: new Date().toISOString(),
        correlationId: actorId,
      });

      await this.invalidateMenuCache();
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

  async update(id: string, dto: UpdateMenuItemDto, actorId: string) {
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
          ...(dto.availableQuantity !== undefined && {
            availableQuantity: dto.availableQuantity,
          }),
          ...(dto.fulfillmentType !== undefined && {
            fulfillmentType: dto.fulfillmentType,
          }),
          // Availability is owned by CHEF via /menu/:id/manual-availability.
          // The generic admin update must not change it.
        },
        include: { category: true },
      });

      await this.outbox.save({
        type: EVENT_NAMES.MENU_ITEM_UPDATED,
        version: 1,
        data: {
          foodId: food.id,
          ...(dto.name !== undefined && { name: dto.name }),
          ...(dto.description !== undefined && { description: dto.description }),
          ...(dto.price !== undefined && { price: food.price.toString() }),
          ...(dto.categoryId !== undefined && { categoryId: dto.categoryId }),
          ...(dto.fulfillmentType !== undefined && {
            fulfillmentType: dto.fulfillmentType,
          }),
        },
        occurredAt: new Date().toISOString(),
        correlationId: actorId,
      });

      await this.invalidateMenuCache();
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
        data: { foodId: id },
        occurredAt: new Date().toISOString(),
        correlationId: actorId,
      });
      await this.invalidateMenuCache();
    } catch (error) {
      if (isPrismaError(error, 'P2025')) {
        throw new NotFoundException('Menu item not found');
      }
      throw error;
    }
  }

  async setManualAvailability(
    id: string,
    dto: UpdateManualAvailabilityDto,
    actorId: string,
  ) {
    const availability = dto.isAvailable ?? dto.isManuallyAvailable;
    if (availability === undefined) {
      throw new BadRequestException('isAvailable is required');
    }

    const existing = await this.prisma.food.findUnique({
      where: { id },
      include: { category: true },
    });
    if (!existing) throw new NotFoundException('Menu item not found');

    const food = await this.prisma.food.update({
      where: { id },
      data: { isAvailable: availability },
      include: { category: true },
    });

    await this.outbox.save({
      type: EVENT_NAMES.MENU_ITEM_AVAILABILITY_CHANGED,
      version: 1,
      data: {
        foodId: id,
        isAvailable: availability,
      },
      occurredAt: new Date().toISOString(),
      correlationId: actorId,
    });

    await this.invalidateMenuCache();
    return toMenuItemResponse(food, this.appUrl);
  }

  async reserve(id: string, quantity: number) {
    const food = await this.prisma.food.findUnique({ where: { id } });
    if (!food) throw new NotFoundException('Menu item not found');
    if (!food.isAvailable) {
      throw new ConflictException('Menu item is not available');
    }
    if (food.availableQuantity === null) {
      return { foodId: id, quantity, availableQuantity: null as number | null };
    }

    const result = await this.prisma.food.updateMany({
      where: {
        id,
        isAvailable: true,
        availableQuantity: { gte: quantity },
      },
      data: { availableQuantity: { decrement: quantity } },
    });
    if (result.count === 0) {
      throw new ConflictException('Insufficient available quantity');
    }

    const updated = await this.prisma.food.findUnique({
      where: { id },
      select: { availableQuantity: true },
    });
    await this.invalidateMenuCache();
    return { foodId: id, quantity, availableQuantity: updated?.availableQuantity ?? null };
  }

  async release(id: string, quantity: number) {
    const food = await this.prisma.food.findUnique({ where: { id } });
    if (!food) throw new NotFoundException('Menu item not found');
    if (food.availableQuantity === null) {
      return { foodId: id, quantity, availableQuantity: null as number | null };
    }

    await this.prisma.food.updateMany({
      where: { id, availableQuantity: { not: null } },
      data: { availableQuantity: { increment: quantity } },
    });

    const updated = await this.prisma.food.findUnique({
      where: { id },
      select: { availableQuantity: true },
    });
    await this.invalidateMenuCache();
    return { foodId: id, quantity, availableQuantity: updated?.availableQuantity ?? null };
  }

  /**
   * Atomically deduct ready-to-serve product stock at order confirmation.
   * The `availableQuantity >= quantity` guard prevents overselling between
   * concurrent confirmations. Idempotent: a prior deduction movement for the
   * same order is detected and skipped so retries never deduct twice.
   */
  async deductStock(
    foodId: string,
    quantity: number,
    orderId: string,
    reason?: string,
  ) {
    const food = await this.prisma.food.findUnique({ where: { id: foodId } });
    if (!food) throw new NotFoundException('Menu item not found');
    if (food.fulfillmentType !== 'READY_TO_SERVE') {
      throw new BadRequestException('Only ready-to-serve items can be stock-deducted');
    }

    // Idempotency: skip if this order already deducted stock for this item.
    const alreadyDeducted = await this.prisma.stockMovement.findFirst({
      where: {
        foodId,
        referenceId: orderId,
        referenceType: 'ORDER_DEDUCT',
      },
    });
    if (alreadyDeducted) {
      const current = await this.prisma.food.findUnique({
        where: { id: foodId },
        select: { availableQuantity: true },
      });
      return {
        foodId,
        quantity,
        availableQuantity: current?.availableQuantity ?? null,
        idempotent: true,
      };
    }

    const previous = food.availableQuantity ?? 0;
    if (previous < quantity) {
      throw new ConflictException('Insufficient stock for ready-to-serve item');
    }

    const newQuantity = previous - quantity;
    const [updateResult] = await this.prisma.$transaction([
      this.prisma.food.updateMany({
        where: { id: foodId, availableQuantity: { gte: quantity } },
        data: { availableQuantity: { decrement: quantity } },
      }),
      this.prisma.stockMovement.create({
        data: {
          foodId,
          type: StockMovementType.ADJUSTMENT,
          quantityChanged: new Prisma.Decimal(-quantity),
          previousQuantity: new Prisma.Decimal(previous),
          newQuantity: new Prisma.Decimal(newQuantity),
          reason: reason ?? 'Ready-to-serve stock deducted at order confirmation',
          referenceId: orderId,
          referenceType: 'ORDER_DEDUCT',
          userName: 'System',
        },
      }),
    ]);
    if (updateResult.count === 0) {
      throw new ConflictException('Insufficient stock for ready-to-serve item');
    }

    await this.invalidateMenuCache();
    return { foodId, quantity, availableQuantity: newQuantity, idempotent: false };
  }

  /**
   * Restore ready-to-serve product stock when an order is cancelled.
   * Idempotent: skips if a restoration movement for the order already exists.
   */
  async restoreStock(
    foodId: string,
    quantity: number,
    orderId: string,
    reason?: string,
  ) {
    const food = await this.prisma.food.findUnique({ where: { id: foodId } });
    if (!food) throw new NotFoundException('Menu item not found');

    // Idempotency: skip if this order already restored stock for this item.
    const alreadyRestored = await this.prisma.stockMovement.findFirst({
      where: {
        foodId,
        referenceId: orderId,
        referenceType: 'ORDER_RESTORE',
      },
    });
    if (alreadyRestored) {
      const current = await this.prisma.food.findUnique({
        where: { id: foodId },
        select: { availableQuantity: true },
      });
      return {
        foodId,
        quantity,
        availableQuantity: current?.availableQuantity ?? null,
        idempotent: true,
      };
    }

    const previous = food.availableQuantity ?? 0;
    const newQuantity = previous + quantity;

    await this.prisma.$transaction([
      this.prisma.food.update({
        where: { id: foodId },
        data: { availableQuantity: newQuantity },
      }),
      this.prisma.stockMovement.create({
        data: {
          foodId,
          type: StockMovementType.ADJUSTMENT,
          quantityChanged: new Prisma.Decimal(quantity),
          previousQuantity: new Prisma.Decimal(previous),
          newQuantity: new Prisma.Decimal(newQuantity),
          reason: reason ?? 'Ready-to-serve stock restored on order cancellation',
          referenceId: orderId,
          referenceType: 'ORDER_RESTORE',
          userName: 'System',
        },
      }),
    ]);

    await this.invalidateMenuCache();
    return { foodId, quantity, availableQuantity: newQuantity, idempotent: false };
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

    await this.invalidateMenuCache();
    return toMenuItemResponse(food, this.appUrl);
  }
}
