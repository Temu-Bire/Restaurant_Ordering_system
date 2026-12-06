import {
  Injectable,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import {
  EVENT_NAMES,
  DomainEvent,
} from '@app/contracts/events.js';

@Injectable()
export class LowStockService {
  private readonly logger = new Logger(LowStockService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: TransactionalOutbox,
  ) {}

  async checkAndAlert(
    requirements: Array<{ ingredientId: string; ingredientName: string; totalQuantity: number; branchId: string }>,
    branchId: string,
    correlationId: string,
  ): Promise<void> {
    for (const req of requirements) {
      await this.checkIngredientLowStock(req.ingredientId, branchId, correlationId);
    }
  }

  async checkIngredientLowStock(
    ingredientId: string,
    branchId: string,
    correlationId: string,
  ): Promise<void> {
    const ingredient = await this.prisma.ingredient.findUnique({
      where: { id: ingredientId },
    });

    if (!ingredient || ingredient.branchId !== branchId) return;
    if (ingredient.status !== 'ACTIVE') return;

    const stock = ingredient.stock;
    const minimum = ingredient.minimum;

    if (stock.lessThanOrEqualTo(minimum)) {
      await this.createOrUpdateAlert(ingredientId, branchId, stock, minimum, correlationId);
    } else {
      await this.resolveAlert(ingredientId, branchId);
    }
  }

  async checkAllLowStock(branchId?: string): Promise<void> {
    const where: Prisma.IngredientWhereInput = {
      status: 'ACTIVE',
    };
    if (branchId) where.branchId = branchId;

    const ingredients = await this.prisma.ingredient.findMany({
      where,
    });

    for (const ing of ingredients) {
      const stock = ing.stock;
      const minimum = ing.minimum;
      if (stock.lessThanOrEqualTo(minimum)) {
        await this.createOrUpdateAlert(ing.id, ing.branchId, stock, minimum, crypto.randomUUID());
      } else {
        await this.resolveAlert(ing.id, ing.branchId);
      }
    }
  }

  private async createOrUpdateAlert(
    ingredientId: string,
    branchId: string,
    stock: Prisma.Decimal,
    minimum: Prisma.Decimal,
    correlationId: string,
  ): Promise<void> {
    const existing = await this.prisma.lowStockAlert.findUnique({
      where: { ingredientId_branchId: { ingredientId, branchId } },
    });

    if (existing) return; // Already alerted, avoid duplicates

    const ingredient = await this.prisma.ingredient.findUnique({
      where: { id: ingredientId },
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.lowStockAlert.create({
        data: {
          ingredientId,
          branchId,
          stockAtAlert: stock,
          minimumAtAlert: minimum,
        },
      });

      const event: DomainEvent = {
        id: crypto.randomUUID(),
        type: EVENT_NAMES.STOCK_LOW,
        version: 1,
        occurredAt: new Date().toISOString(),
        correlationId,
        branchId,
        data: {
          ingredientId,
          ingredientName: ingredient?.name ?? 'Unknown',
          branchId,
          currentStock: stock.toString(),
          minimumStock: minimum.toString(),
          occurredAt: new Date().toISOString(),
        },
      };

      await this.outbox.save(event, tx);
    });

    this.logger.warn(`Low stock alert: ${ingredient?.name} at branch ${branchId} - stock: ${stock.toString()}, minimum: ${minimum.toString()}`);
  }

  private async resolveAlert(ingredientId: string, branchId: string): Promise<void> {
    await this.prisma.lowStockAlert.updateMany({
      where: {
        ingredientId,
        branchId,
        resolvedAt: null,
      },
      data: {
        resolvedAt: new Date(),
      },
    });
  }
}
﻿
