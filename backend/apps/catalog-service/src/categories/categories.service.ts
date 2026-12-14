import {
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { isPrismaError } from '../common/prisma-errors.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { UpdateCategoryDto } from './dto/update-category.dto.js';
import { toCategoryResponse } from './dto/category-response.js';
import { MenuCacheService } from '../cache/menu-cache.service.js';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly cache?: MenuCacheService,
  ) {}

  private async invalidateCaches() {
    try {
      await this.cache?.invalidatePattern('categories:*');
      await this.cache?.invalidatePattern('menu:*');
    } catch {
      // cache invalidation must never fail the mutation
    }
  }

  async findAll() {
    const cached = await this.cache?.get<any>('categories:list');
    if (cached) return cached;

    const categories = await this.prisma.category.findMany({
      orderBy: [{ orderIndex: 'asc' }, { createdAt: 'asc' }],
    });
    const result = categories.map((c) => toCategoryResponse(c));
    await this.cache?.set('categories:list', result, 120);
    return result;
  }

  async create(dto: CreateCategoryDto, actorId: string) {
    const existing = await this.prisma.category.findFirst({
      where: { name: { equals: dto.name, mode: 'insensitive' } },
    });
    if (existing) throw new ConflictException('That category already exists');

    try {
      const category = await this.prisma.category.create({
        data: {
          name: dto.name,
          orderIndex: dto.orderIndex ?? 0,
          isActive: true,
        },
      });
      await this.invalidateCaches();
      return toCategoryResponse(category);
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException('That category already exists');
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateCategoryDto, actorId: string) {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Category not found');

    if (
      dto.name &&
      dto.name.toLowerCase() !== existing.name.toLowerCase()
    ) {
      const duplicate = await this.prisma.category.findFirst({
        where: {
          name: { equals: dto.name, mode: 'insensitive' },
          id: { not: id },
        },
      });
      if (duplicate) throw new ConflictException('That category already exists');
    }

    try {
      const category = await this.prisma.category.update({
        where: { id },
        data: {
          ...(dto.name !== undefined && { name: dto.name }),
          ...(dto.orderIndex !== undefined && { orderIndex: dto.orderIndex }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        },
      });
      await this.invalidateCaches();
      return toCategoryResponse(category);
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException('That category already exists');
      }
      throw error;
    }
  }

  async remove(id: string, actorId: string) {
    const existing = await this.prisma.category.findUnique({
      where: { id },
      include: { foods: { select: { id: true } } },
    });
    if (!existing) throw new NotFoundException('Category not found');

    if (existing.foods.length > 0) {
      throw new ConflictException(
        `Cannot delete category "${existing.name}" because it contains ${existing.foods.length} menu item(s). Reassign or delete the items first.`,
      );
    }

    try {
      await this.prisma.category.delete({ where: { id } });
      await this.invalidateCaches();
    } catch (error) {
      if (isPrismaError(error, 'P2025')) {
        throw new NotFoundException('Category not found');
      }
      throw error;
    }
  }
}