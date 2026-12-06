import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';

export interface StockMovementResponse {
  id: string;
  ingredientId: string;
  ingredientName: string;
  branchId: string;
  type: string;
  quantityChanged: number;
  previousQuantity: number;
  newQuantity: number;
  availableAfter: number;
  reservedAfter: number;
  reason: string | null;
  referenceId: string | null;
  referenceType: string | null;
  userId: string | null;
  userName: string | null;
  createdAt: string;
}

@Injectable()
export class StockMovementService {
  constructor(private readonly prisma: PrismaService) {}

  async record(
    tx: any,
    params: {
      ingredientId: string;
      branchId: string;
      type: string;
      quantityChanged: Prisma.Decimal;
      previousQuantity: Prisma.Decimal;
      newQuantity: Prisma.Decimal;
      availableAfter: Prisma.Decimal;
      reservedAfter: Prisma.Decimal;
      reason?: string | null;
      referenceId?: string | null;
      referenceType?: string | null;
      userId?: string | null;
      userName?: string | null;
    },
  ) {
    return tx.stockMovement.create({
      data: {
        ingredientId: params.ingredientId,
        branchId: params.branchId,
        type: params.type as any,
        quantityChanged: params.quantityChanged,
        previousQuantity: params.previousQuantity,
        newQuantity: params.newQuantity,
        availableAfter: params.availableAfter,
        reservedAfter: params.reservedAfter,
        reason: params.reason ?? null,
        referenceId: params.referenceId ?? null,
        referenceType: params.referenceType ?? null,
        userId: params.userId ?? null,
        userName: params.userName ?? null,
      },
    });
  }

  async findMovements(
    branchId: string,
    query?: {
      ingredientId?: string;
      type?: string;
      limit?: number;
    },
  ): Promise<StockMovementResponse[]> {
    const where: Prisma.StockMovementWhereInput = {
      branchId,
    };
    if (query?.ingredientId) where.ingredientId = query.ingredientId;
    if (query?.type) where.type = query.type;

    const movements = await this.prisma.stockMovement.findMany({
      where,
      include: {
        ingredient: { select: { id: true, name: true, unit: true, sku: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: query?.limit ?? 100,
    });

    return movements.map((m) => ({
      id: m.id,
      ingredientId: m.ingredientId,
      ingredientName: m.ingredient.name,
      branchId: m.branchId,
      type: m.type,
      quantityChanged: m.quantityChanged.toNumber(),
      previousQuantity: m.previousQuantity.toNumber(),
      newQuantity: m.newQuantity.toNumber(),
      availableAfter: m.availableAfter.toNumber(),
      reservedAfter: m.reservedAfter.toNumber(),
      reason: m.reason,
      referenceId: m.referenceId,
      referenceType: m.referenceType,
      userId: m.userId,
      userName: m.userName,
      createdAt: m.createdAt.toISOString(),
    }));
  }
}
﻿
