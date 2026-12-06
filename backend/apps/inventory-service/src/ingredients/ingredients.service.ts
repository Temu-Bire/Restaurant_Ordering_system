import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import {
  EVENT_NAMES,
  DomainEvent,
} from '@app/contracts/events.js';
import { CreateIngredientDto } from './dto/create-ingredient.dto.js';
import { UpdateIngredientDto } from './dto/update-ingredient.dto.js';
import { IngredientQueryDto } from './dto/ingredient-query.dto.js';
import { calculateStockStatus } from './stock-calculation.helper.js';

export interface IngredientResponse {
  id: string;
  name: string;
  branchId: string;
  unit: string;
  description: string | null;
  sku: string | null;
  category: string;
  status: string;
  stock: number;
  minimum: number;
  reserved: number;
  available: number;
  unitCost: number;
  storageLocation: string | null;
  expiryDate: string | null;
  stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
  createdAt: string;
  updatedAt: string;
}

@Injectable()
export class IngredientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: TransactionalOutbox,
  ) {}

  async findAll(
    query: IngredientQueryDto,
  ): Promise<{ data: IngredientResponse[]; total: number }> {
    const where: Prisma.IngredientWhereInput = {};

    if (query.branchId) {
      where.branchId = query.branchId;
    }

    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { sku: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
      ];
    }

    if (query.category && query.category !== 'all') {
      where.category = query.category;
    }

    if (query.status && query.status !== 'all') {
      where.status =
        query.status.toUpperCase() === 'INACTIVE'
          ? 'INACTIVE'
          : 'ACTIVE';
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.ingredient.findMany({
        where,
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.ingredient.count({ where }),
    ]);

    return {
      data: items.map((item) => this.toResponse(item)),
      total,
    };
  }

  async findOne(id: string): Promise<IngredientResponse> {
    const item = await this.prisma.ingredient.findUnique({
      where: { id },
    });
    if (!item) throw new NotFoundException('Ingredient not found');
    return this.toResponse(item);
  }

  async findByBranchAndName(
    branchId: string,
    name: string,
  ): Promise<IngredientResponse | null> {
    const item = await this.prisma.ingredient.findFirst({
      where: { branchId, name },
    });
    if (!item) return null;
    return this.toResponse(item);
  }
﻿

  async create(
    dto: CreateIngredientDto,
    branchId: string,
    userId?: string,
    userName?: string,
  ): Promise<IngredientResponse> {
    const sku =
      dto.sku?.trim() || `ING-${Date.now().toString(36).toUpperCase()}`;

    try {
      const item = await this.prisma.$transaction(async (tx) => {
        const created = await tx.ingredient.create({
          data: {
            name: dto.name.trim(),
            branchId,
            category: dto.category ?? 'INGREDIENTS',
            sku,
            stock: dto.stock !== undefined ? new Prisma.Decimal(dto.stock) : new Prisma.Decimal(0),
            minimum: dto.minimum !== undefined ? new Prisma.Decimal(dto.minimum) : new Prisma.Decimal(5),
            unit: dto.unit?.trim() || 'kg',
            unitCost: dto.unitCost !== undefined ? new Prisma.Decimal(dto.unitCost) : new Prisma.Decimal(0),
            expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
            storageLocation: dto.storageLocation?.trim() || null,
            status: dto.status ?? 'ACTIVE',
            description: dto.description?.trim() || null,
          },
        });

        if (dto.stock && dto.stock > 0) {
          await this.recordMovement(tx, {
            ingredientId: created.id,
            branchId,
            type: 'RECEIVE',
            quantityChanged: new Prisma.Decimal(dto.stock),
            previousQuantity: new Prisma.Decimal(0),
            newQuantity: new Prisma.Decimal(dto.stock),
            reason: 'Initial stock on ingredient registration',
            userId,
            userName,
            referenceType: 'registration',
          });
        }

        return created;
      });

      return this.toResponse(item);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('An ingredient with this name or SKU already exists for this branch');
      }
      throw error;
    }
  }

  async update(
    id: string,
    dto: UpdateIngredientDto,
    branchId: string,
  ): Promise<IngredientResponse> {
    const existing = await this.prisma.ingredient.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Ingredient not found');
    if (existing.branchId !== branchId) {
      throw new Error('Ingredient does not belong to this branch');
    }

    try {
      const updated = await this.prisma.ingredient.update({
        where: { id },
        data: {
          ...(dto.name && { name: dto.name.trim() }),
          ...(dto.category && { category: dto.category }),
          ...(dto.sku !== undefined && { sku: dto.sku.trim() || null }),
          ...(dto.unit && { unit: dto.unit.trim() }),
          ...(dto.minimum !== undefined && { minimum: new Prisma.Decimal(dto.minimum) }),
          ...(dto.unitCost !== undefined && { unitCost: new Prisma.Decimal(dto.unitCost) }),
          ...(dto.expiryDate !== undefined && {
            expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
          }),
          ...(dto.storageLocation !== undefined && {
            storageLocation: dto.storageLocation.trim() || null,
          }),
          ...(dto.status && { status: dto.status }),
          ...(dto.description !== undefined && {
            description: dto.description.trim() || null,
          }),
        },
      });
      return this.toResponse(updated);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('An ingredient with this name or SKU already exists for this branch');
      }
      throw error;
    }
  }

  async toggleStatus(
    id: string,
    branchId: string,
  ): Promise<IngredientResponse> {
    const item = await this.prisma.ingredient.findUnique({
      where: { id },
    });
    if (!item) throw new NotFoundException('Ingredient not found');
    if (item.branchId !== branchId) {
      throw new Error('Ingredient does not belong to this branch');
    }

    const nextStatus =
      item.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';

    const updated = await this.prisma.ingredient.update({
      where: { id },
      data: { status: nextStatus },
    });
    return this.toResponse(updated);
  }

  async remove(id: string, branchId: string): Promise<void> {
    const existing = await this.prisma.ingredient.findUnique({
      where: { id },
      include: { recipeLines: true },
    });
    if (!existing) throw new NotFoundException('Ingredient not found');
    if (existing.branchId !== branchId) {
      throw new Error('Ingredient does not belong to this branch');
    }

    if (existing.recipeLines.length > 0) {
      throw new BadRequestException(
        'Cannot delete ingredient because it is used in active recipes',
      );
    }

    await this.prisma.ingredient.delete({ where: { id } });
  }
  private toResponse(item: any): IngredientResponse {
    const stock = item.stock.toNumber();
    const minimum = item.minimum.toNumber();
    const reserved = item.reserved.toNumber();
    return {
      id: item.id,
      name: item.name,
      branchId: item.branchId,
      unit: item.unit,
      description: item.description,
      sku: item.sku,
      category: item.category,
      status: item.status,
      stock,
      minimum,
      reserved,
      available: stock - reserved,
      unitCost: item.unitCost.toNumber(),
      storageLocation: item.storageLocation,
      expiryDate: item.expiryDate?.toISOString() ?? null,
      stockStatus: calculateStockStatus(stock, minimum),
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    };
  }

  private async recordMovement(
    tx: any,
    params: {
      ingredientId: string;
      branchId: string;
      type: string;
      quantityChanged: Prisma.Decimal;
      previousQuantity: Prisma.Decimal;
      newQuantity: Prisma.Decimal;
      reason?: string;
      userId?: string;
      userName?: string;
      referenceId?: string;
      referenceType?: string;
    },
  ) {
    const reservedAfter = new Prisma.Decimal(0);

    await tx.stockMovement.create({
      data: {
        ingredientId: params.ingredientId,
        branchId: params.branchId,
        type: params.type as any,
        quantityChanged: params.quantityChanged,
        previousQuantity: params.previousQuantity,
        newQuantity: params.newQuantity,
        availableAfter: params.newQuantity.sub(reservedAfter),
        reservedAfter,
        reason: params.reason ?? null,
        referenceId: params.referenceId ?? null,
        referenceType: params.referenceType ?? null,
        userId: params.userId ?? null,
        userName: params.userName ?? null,
      },
    });
  }
}