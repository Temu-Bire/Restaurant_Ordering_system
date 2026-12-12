import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client-catalog';
import { PrismaService } from '../prisma/prisma.service.js';
import { isPrismaError } from '../common/prisma-errors.js';
import {
  AdjustStockDto,
  CountStockDto,
  CreateIngredientDto,
  ReceiveStockDto,
  UpdateIngredientDto,
  WasteStockDto,
} from './dto/ingredient.dto.js';

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export function calculateStockStatus(stock: number, minimum: number): StockStatus {
  if (stock <= 0) return 'out_of_stock';
  if (stock <= minimum) return 'low_stock';
  return 'in_stock';
}

@Injectable()
export class IngredientsService {
  constructor(private readonly prisma: PrismaService) {}

  private toResponse(item: any) {
    const stock = item.stock.toNumber();
    const minimum = item.minimum.toNumber();
    return {
      id: item.id,
      name: item.name,
      unit: item.unit,
      description: item.description ?? null,
      stock,
      minimum,
      unitCost: item.unitCost.toNumber(),
      isActive: item.isActive,
      status: item.isActive ? 'active' : 'inactive',
      stockStatus: calculateStockStatus(stock, minimum),
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    };
  }

  private toMovementResponse(movement: any, ingredient?: any) {
    return {
      id: movement.id,
      ingredientId: movement.ingredientId,
      ingredientName: ingredient?.name ?? movement.ingredient?.name ?? null,
      unit: ingredient?.unit ?? movement.ingredient?.unit ?? null,
      type: movement.type,
      quantityChanged: movement.quantityChanged.toNumber(),
      previousQuantity: movement.previousQuantity.toNumber(),
      newQuantity: movement.newQuantity.toNumber(),
      reason: movement.reason ?? null,
      userId: movement.userId ?? null,
      userName: movement.userName ?? null,
      referenceId: movement.referenceId ?? null,
      referenceType: movement.referenceType ?? null,
      createdAt: movement.createdAt.toISOString(),
      date: movement.createdAt.toISOString(),
    };
  }

  async findAll(query: { search?: string; stockStatus?: string; status?: string }) {
    const where: any = {};
    if (query.search?.trim()) {
      where.name = { contains: query.search.trim(), mode: 'insensitive' };
    }
    if (query.status === 'active' || query.status === 'ACTIVE') where.isActive = true;
    if (query.status === 'inactive' || query.status === 'INACTIVE') where.isActive = false;

    let items = await this.prisma.ingredient.findMany({
      where,
      orderBy: [{ name: 'asc' }],
    });

    if (query.stockStatus) {
      items = items.filter(
        (i) =>
          calculateStockStatus(i.stock.toNumber(), i.minimum.toNumber()) ===
          query.stockStatus,
      );
    }

    return items.map((item) => this.toResponse(item));
  }

  async findLowStock() {
    const items = await this.prisma.ingredient.findMany({
      where: { isActive: true },
      orderBy: [{ name: 'asc' }],
    });
    return items
      .filter((i) => i.stock.toNumber() <= i.minimum.toNumber())
      .map((item) => this.toResponse(item));
  }

  async findOne(id: string) {
    const item = await this.prisma.ingredient.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Ingredient not found');
    return this.toResponse(item);
  }

  async create(dto: CreateIngredientDto, userId?: string, userName?: string) {
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const item = await tx.ingredient.create({
          data: {
            name: dto.name.trim(),
            unit: dto.unit?.trim() || 'kg',
            description: dto.description?.trim() || null,
            stock: new Prisma.Decimal(dto.stock ?? 0),
            minimum: new Prisma.Decimal(dto.minimum ?? 5),
            unitCost: new Prisma.Decimal(dto.unitCost ?? 0),
            isActive: dto.isActive ?? true,
          },
        });

        if (dto.stock && dto.stock > 0) {
          await tx.stockMovement.create({
            data: {
              ingredientId: item.id,
              type: 'PURCHASE',
              quantityChanged: new Prisma.Decimal(dto.stock),
              previousQuantity: new Prisma.Decimal(0),
              newQuantity: new Prisma.Decimal(dto.stock),
              reason: 'Initial stock on ingredient registration',
              userId: userId ?? null,
              userName: userName ?? null,
              referenceType: 'registration',
            },
          });
        }
        return item;
      });
      return this.toResponse(created);
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException('An ingredient with this name already exists');
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateIngredientDto) {
    const existing = await this.prisma.ingredient.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Ingredient not found');

    try {
      const updated = await this.prisma.ingredient.update({
        where: { id },
        data: {
          ...(dto.name !== undefined && { name: dto.name.trim() }),
          ...(dto.unit !== undefined && { unit: dto.unit.trim() }),
          ...(dto.description !== undefined && {
            description: dto.description?.trim() || null,
          }),
          ...(dto.minimum !== undefined && { minimum: new Prisma.Decimal(dto.minimum) }),
          ...(dto.unitCost !== undefined && { unitCost: new Prisma.Decimal(dto.unitCost) }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        },
      });
      return this.toResponse(updated);
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException('An ingredient with this name already exists');
      }
      throw error;
    }
  }

  async toggleStatus(id: string) {
    const item = await this.prisma.ingredient.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Ingredient not found');
    const updated = await this.prisma.ingredient.update({
      where: { id },
      data: { isActive: !item.isActive },
    });
    return this.toResponse(updated);
  }

  async remove(id: string) {
    const existing = await this.prisma.ingredient.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Ingredient not found');
    await this.prisma.ingredient.delete({ where: { id } });
  }

  private async applyMovement(
    id: string,
    type: 'PURCHASE' | 'ADJUSTMENT' | 'COUNT' | 'WASTE',
    compute: (current: Prisma.Decimal) => Prisma.Decimal,
    opts: { reason?: string; userId?: string; userName?: string; costPerUnit?: number },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.ingredient.findUnique({ where: { id } });
      if (!item) throw new NotFoundException('Ingredient not found');

      const previous = item.stock;
      const next = compute(previous);
      if (next.lessThan(0)) {
        throw new BadRequestException('Stock cannot go below zero');
      }
      const delta = next.sub(previous);

      const data: any = { stock: next };
      if (opts.costPerUnit !== undefined) {
        data.unitCost = new Prisma.Decimal(opts.costPerUnit);
      }

      const updated = await tx.ingredient.update({ where: { id }, data });

      await tx.stockMovement.create({
        data: {
          ingredientId: id,
          type,
          quantityChanged: delta,
          previousQuantity: previous,
          newQuantity: next,
          reason: opts.reason ?? null,
          userId: opts.userId ?? null,
          userName: opts.userName ?? null,
        },
      });

      return this.toResponse(updated);
    });
  }

  async receive(id: string, dto: ReceiveStockDto, userId?: string, userName?: string) {
    const qty = new Prisma.Decimal(dto.quantity);
    return this.applyMovement(id, 'PURCHASE', (cur) => cur.add(qty), {
      reason: dto.reason ?? dto.notes ?? 'Stock received',
      userId,
      userName,
      costPerUnit: dto.costPerUnit,
    });
  }

  async waste(id: string, dto: WasteStockDto, userId?: string, userName?: string) {
    const qty = new Prisma.Decimal(dto.quantity);
    return this.applyMovement(id, 'WASTE', (cur) => cur.sub(qty), {
      reason: dto.reason ?? dto.notes ?? 'Waste / spoilage',
      userId,
      userName,
    });
  }

  async count(id: string, dto: CountStockDto, userId?: string, userName?: string) {
    const counted = new Prisma.Decimal(dto.countedStock);
    return this.applyMovement(id, 'COUNT', () => counted, {
      reason: dto.notes ?? 'Physical stock count',
      userId,
      userName,
    });
  }

  async adjust(id: string, dto: AdjustStockDto, userId?: string, userName?: string) {
    const target = new Prisma.Decimal(dto.newStock);
    return this.applyMovement(id, 'ADJUSTMENT', () => target, {
      reason: dto.reason ?? dto.notes ?? 'Manual adjustment',
      userId,
      userName,
    });
  }

  async listMovements(query: { ingredientId?: string; type?: string; limit?: number }) {
    const where: any = {};
    if (query.ingredientId) where.ingredientId = query.ingredientId;
    if (query.type) where.type = query.type;

    const movements = await this.prisma.stockMovement.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: query.limit && query.limit > 0 ? query.limit : 100,
      include: { ingredient: { select: { name: true, unit: true } } },
    });
    return movements.map((m: any) => this.toMovementResponse(m, m.ingredient));
  }
}
