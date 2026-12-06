import {
  BadRequestException,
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
import { ReceiveStockDto } from './dto/receive-stock.dto.js';
import { AdjustStockDto } from './dto/adjust-stock.dto.js';
import { DeductStockDto } from './dto/deduct-stock.dto.js';
import { ReserveStockDto } from './dto/reserve-stock.dto.js';
import { ReleaseStockDto } from './dto/release-stock.dto.js';
import { TransferStockDto } from './dto/transfer-stock.dto.js';
import { calculateStockStatus, toDecimal } from '../ingredients/stock-calculation.helper.js';

export interface StockItemResponse {
  id: string;
  name: string;
  branchId: string;
  unit: string;
  stock: number;
  minimum: number;
  reserved: number;
  available: number;
  stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
}

@Injectable()
export class StockService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: TransactionalOutbox,
  ) {}

  async receiveStock(
    ingredientId: string,
    dto: ReceiveStockDto,
    branchId: string,
    userId: string,
    userName: string,
  ): Promise<StockItemResponse> {
    return this.prisma.$transaction(async (tx) => {
      const ingredient = await tx.ingredient.findUnique({
        where: { id: ingredientId },
      });
      if (!ingredient) throw new NotFoundException('Ingredient not found');
      if (ingredient.branchId !== branchId) {
        throw new Error('Ingredient does not belong to this branch');
      }

      const qty = toDecimal(dto.quantity);
      const prevStock = ingredient.stock;
      const newStock = prevStock.add(qty);

      const updateData: any = { stock: newStock };
      if (dto.costPerUnit !== undefined) {
        updateData.unitCost = toDecimal(dto.costPerUnit);
      }

      const updated = await tx.ingredient.update({
        where: { id: ingredientId },
        data: updateData,
      });

      const reserved = ingredient.reserved;
      await tx.stockMovement.create({
        data: {
          ingredientId,
          branchId,
          type: 'RECEIVE',
          quantityChanged: qty,
          previousQuantity: prevStock,
          newQuantity: newStock,
          availableAfter: newStock.sub(reserved),
          reservedAfter: reserved,
          reason: dto.reason ?? dto.notes ?? 'Stock received',
          userId,
          userName,
        },
      });

      return this.toResponse(updated);
    });
  }

  async adjustStock(
    ingredientId: string,
    dto: AdjustStockDto,
    branchId: string,
    userId: string,
    userName: string,
  ): Promise<StockItemResponse> {
    return this.prisma.$transaction(async (tx) => {
      const ingredient = await tx.ingredient.findUnique({
        where: { id: ingredientId },
      });
      if (!ingredient) throw new NotFoundException('Ingredient not found');
      if (ingredient.branchId !== branchId) {
        throw new Error('Ingredient does not belong to this branch');
      }

      const target = toDecimal(dto.newStock);
      const prevStock = ingredient.stock;
      const delta = target.sub(prevStock);

      const updated = await tx.ingredient.update({
        where: { id: ingredientId },
        data: { stock: target },
      });

      const reserved = ingredient.reserved;
      await tx.stockMovement.create({
        data: {
          ingredientId,
          branchId,
          type: 'ADJUSTMENT',
          quantityChanged: delta,
          previousQuantity: prevStock,
          newQuantity: target,
          availableAfter: target.sub(reserved),
          reservedAfter: reserved,
          reason: dto.reason,
          userId,
          userName,
        },
      });

      return this.toResponse(updated);
    });
  }
﻿

  async deductStock(
    ingredientId: string,
    dto: DeductStockDto,
    branchId: string,
    userId: string,
    userName: string,
  ): Promise<StockItemResponse> {
    const qty = toDecimal(dto.quantity);

    const result = await this.prisma.$transaction(async (tx) => {
      const ingredient = await tx.ingredient.findUnique({
        where: { id: ingredientId },
      });
      if (!ingredient) throw new NotFoundException('Ingredient not found');
      if (ingredient.branchId !== branchId) {
        throw new Error('Ingredient does not belong to this branch');
      }

      const available = ingredient.stock.sub(ingredient.reserved);
      if (available.lessThan(qty)) {
        throw new BadRequestException(
          `Insufficient available stock for ${ingredient.name}. Available: ${available.toNumber()}, requested: ${qty.toNumber()}`,
        );
      }

      const prevStock = ingredient.stock;
      const newStock = prevStock.sub(qty);

      const updated = await tx.ingredient.update({
        where: { id: ingredientId },
        data: { stock: newStock },
      });

      await tx.stockMovement.create({
        data: {
          ingredientId,
          branchId,
          type: 'DEDUCTION',
          quantityChanged: qty.negated(),
          previousQuantity: prevStock,
          newQuantity: newStock,
          availableAfter: newStock.sub(ingredient.reserved),
          reservedAfter: ingredient.reserved,
          reason: dto.reason,
          referenceId: dto.referenceId ?? null,
          referenceType: dto.referenceType ?? null,
          userId,
          userName,
        },
      });

      return this.toResponse(updated);
    });

    return result;
  }

  async reserveStock(
    ingredientId: string,
    dto: ReserveStockDto,
    branchId: string,
    userId: string,
    userName: string,
  ): Promise<StockItemResponse> {
    const qty = toDecimal(dto.quantity);

    const result = await this.prisma.$transaction(async (tx) => {
      const ingredient = await tx.ingredient.findUnique({
        where: { id: ingredientId },
      });
      if (!ingredient) throw new NotFoundException('Ingredient not found');
      if (ingredient.branchId !== branchId) {
        throw new Error('Ingredient does not belong to this branch');
      }

      const available = ingredient.stock.sub(ingredient.reserved);
      if (available.lessThan(qty)) {
        throw new BadRequestException(
          `Insufficient available stock for ${ingredient.name} to reserve. Available: ${available.toNumber()}, requested: ${qty.toNumber()}`,
        );
      }

      const prevReserved = ingredient.reserved;
      const newReserved = prevReserved.add(qty);

      const updated = await tx.ingredient.update({
        where: { id: ingredientId },
        data: { reserved: newReserved },
      });

      await tx.stockMovement.create({
        data: {
          ingredientId,
          branchId,
          type: 'RESERVATION',
          quantityChanged: qty,
          previousQuantity: ingredient.stock,
          newQuantity: ingredient.stock,
          availableAfter: ingredient.stock.sub(newReserved),
          reservedAfter: newReserved,
          reason: dto.reason,
          referenceId: dto.referenceId ?? null,
          referenceType: dto.referenceType ?? null,
          userId,
          userName,
        },
      });

      return this.toResponse(updated);
    });

    return result;
  }

  async releaseStock(
    ingredientId: string,
    dto: ReleaseStockDto,
    branchId: string,
    userId: string,
    userName: string,
  ): Promise<StockItemResponse> {
    const qty = toDecimal(dto.quantity);

    const result = await this.prisma.$transaction(async (tx) => {
      const ingredient = await tx.ingredient.findUnique({
        where: { id: ingredientId },
      });
      if (!ingredient) throw new NotFoundException('Ingredient not found');
      if (ingredient.branchId !== branchId) {
        throw new Error('Ingredient does not belong to this branch');
      }

      if (ingredient.reserved.lessThan(qty)) {
        throw new BadRequestException(
          `Insufficient reserved stock for ${ingredient.name} to release. Reserved: ${ingredient.reserved.toNumber()}, requested: ${qty.toNumber()}`,
        );
      }

      const prevReserved = ingredient.reserved;
      const newReserved = prevReserved.sub(qty);

      const updated = await tx.ingredient.update({
        where: { id: ingredientId },
        data: { reserved: newReserved },
      });

      await tx.stockMovement.create({
        data: {
          ingredientId,
          branchId,
          type: 'RELEASE',
          quantityChanged: qty.negated(),
          previousQuantity: ingredient.stock,
          newQuantity: ingredient.stock,
          availableAfter: ingredient.stock.sub(newReserved),
          reservedAfter: newReserved,
          reason: dto.reason,
          referenceId: dto.referenceId ?? null,
          referenceType: dto.referenceType ?? null,
          userId,
          userName,
        },
      });

      return this.toResponse(updated);
    });

    return result;
  }
  async transferStock(
    dto: TransferStockDto,
    branchId: string,
    userId: string,
    userName: string,
  ): Promise<{ source: StockItemResponse; destination: StockItemResponse }> {
    const [sourceIngredient, destIngredient] = await this.prisma.$transaction(
      async (tx) => {
        const source = await tx.ingredient.findUnique({
          where: { id: dto.ingredientId },
        });
        if (!source) throw new NotFoundException('Source ingredient not found');
        if (source.branchId !== dto.sourceBranchId) {
          throw new Error('Source ingredient does not belong to source branch');
        }

        let dest = await tx.ingredient.findFirst({
          where: {
            branchId: dto.destinationBranchId,
            name: source.name,
          },
        });

        if (!dest) {
          dest = await tx.ingredient.create({
            data: {
              name: source.name,
              branchId: dto.destinationBranchId,
              unit: source.unit,
              description: source.description,
              sku: source.sku,
              category: source.category,
              status: source.status,
              stock: new Prisma.Decimal(0),
              minimum: source.minimum,
              reserved: new Prisma.Decimal(0),
              unitCost: source.unitCost,
              storageLocation: source.storageLocation,
              expiryDate: source.expiryDate,
              description: source.description,
            },
          });
        }

        return [source, dest] as const;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    const qty = toDecimal(dto.quantity);

    const sourceResult = await this.reserveStock(
      dto.ingredientId,
      {
        quantity: qty.toNumber(),
        reason: dto.reason,
        referenceId: `transfer-${dto.ingredientId}`,
        referenceType: 'transfer',
      },
      dto.sourceBranchId,
      userId,
      userName,
    );

    const destResult = await this.receiveStock(
      destIngredient.id,
      {
        quantity: qty.toNumber(),
        reason: `Transfer received from ${dto.sourceBranchId}: ${dto.reason}`,
      },
      dto.destinationBranchId,
      userId,
      userName,
    );

    await this.prisma.$transaction(async (tx) => {
      await tx.stockMovement.create({
        data: {
          ingredientId: dto.ingredientId,
          branchId: dto.sourceBranchId,
          type: 'TRANSFER_OUT',
          quantityChanged: qty.negated(),
          previousQuantity: sourceIngredient.stock,
          newQuantity: sourceIngredient.stock.sub(qty),
          availableAfter: sourceIngredient.stock.sub(sourceIngredient.reserved).sub(qty),
          reservedAfter: sourceIngredient.reserved.add(qty),
          reason: `Transfer to ${dto.destinationBranchId}: ${dto.reason}`,
          userId,
          userName,
          referenceType: 'transfer',
        },
      });

      await tx.stockMovement.create({
        data: {
          ingredientId: destIngredient.id,
          branchId: dto.destinationBranchId,
          type: 'TRANSFER_IN',
          quantityChanged: qty,
          previousQuantity: destIngredient.stock,
          newQuantity: destIngredient.stock.add(qty),
          availableAfter: destIngredient.stock.add(qty).sub(destIngredient.reserved),
          reservedAfter: destIngredient.reserved,
          reason: `Transfer from ${dto.sourceBranchId}: ${dto.reason}`,
          userId,
          userName,
          referenceType: 'transfer',
        },
      });
    });

    return { source: sourceResult, destination: destResult };
  }

  private toResponse(ingredient: any): StockItemResponse {
    const stock = ingredient.stock.toNumber();
    const minimum = ingredient.minimum.toNumber();
    const reserved = ingredient.reserved.toNumber();
    return {
      id: ingredient.id,
      name: ingredient.name,
      branchId: ingredient.branchId,
      unit: ingredient.unit,
      stock,
      minimum,
      reserved,
      available: stock - reserved,
      stockStatus: calculateStockStatus(stock, minimum),
    };
  }
}