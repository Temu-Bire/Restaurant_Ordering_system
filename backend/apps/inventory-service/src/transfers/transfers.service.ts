import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { CreateTransferDto } from './dto/create-transfer.dto.js';
import { ApproveTransferDto } from './dto/approve-transfer.dto.js';
import { ReceiveTransferDto } from './dto/receive-transfer.dto.js';
import { StockService } from '../stock/stock.service.js';

export interface TransferResponse {
  id: string;
  transferNumber: string;
  sourceBranchId: string;
  destinationBranchId: string;
  status: string;
  notes: string | null;
  createdById: string | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  approvedById: string | null;
  receivedAt: string | null;
  receivedById: string | null;
  items: TransferItemResponse[];
}

export interface TransferItemResponse {
  id: string;
  ingredientId: string;
  ingredientName: string;
  unit: string;
  quantity: number;
  receivedQuantity: number;
}

@Injectable()
export class TransfersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: TransactionalOutbox,
    private readonly stockService: StockService,
  ) {}

  async findAll(branchId?: string): Promise<TransferResponse[]> {
    const where = branchId
      ? {
          OR: [{ sourceBranchId: branchId }, { destinationBranchId: branchId }],
        }
      : {};
    const transfers = await this.prisma.transfer.findMany({
      where,
      include: {
        items: { include: { ingredient: { select: { id: true, name: true, unit: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return transfers.map((t) => this.toResponse(t));
  }

  async findOne(id: string): Promise<TransferResponse> {
    const transfer = await this.prisma.transfer.findUnique({
      where: { id },
      include: {
        items: { include: { ingredient: { select: { id: true, name: true, unit: true } } } },
      },
    });
    if (!transfer) throw new NotFoundException('Transfer not found');
    return this.toResponse(transfer);
  }
﻿

  async create(
    dto: CreateTransferDto,
    sourceBranchId: string,
    userId: string,
    userName: string,
  ): Promise<TransferResponse> {
    const transferNumber = `TR-${Date.now().toString(36).toUpperCase()}`;

    const transfer = await this.prisma.$transaction(async (tx) => {
      const created = await tx.transfer.create({
        data: {
          transferNumber,
          sourceBranchId,
          destinationBranchId: dto.destinationBranchId,
          status: 'PENDING',
          notes: dto.notes ?? null,
          createdById: userId,
          createdByName: userName,
        },
      });

      for (const item of dto.items) {
        const ingredient = await tx.ingredient.findUnique({
          where: { id: item.ingredientId },
        });
        if (!ingredient) {
          throw new NotFoundException(`Ingredient ${item.ingredientId} not found`);
        }
        if (ingredient.branchId !== sourceBranchId) {
          throw new Error(`Ingredient ${item.ingredientId} does not belong to source branch`);
        }

        await tx.transferItem.create({
          data: {
            transferId: created.id,
            ingredientId: item.ingredientId,
            ingredientName: ingredient.name,
            unit: ingredient.unit,
            quantity: new Prisma.Decimal(item.quantity),
            receivedQuantity: new Prisma.Decimal(0),
            branchId: sourceBranchId,
          },
        });
      }

      return created;
    });

    return this.findOne(transfer.id);
  }
  async approve(
    id: string,
    dto: ApproveTransferDto,
    branchId: string,
    userId: string,
    userName: string,
  ): Promise<TransferResponse> {
    const transfer = await this.prisma.transfer.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!transfer) throw new NotFoundException('Transfer not found');
    if (transfer.sourceBranchId !== branchId && transfer.destinationBranchId !== branchId) {
      throw new Error('Transfer does not belong to this branch');
    }
    if (transfer.status !== 'PENDING') {
      throw new BadRequestException(`Transfer is already ${transfer.status}`);
    }

    const updated = await this.prisma.transfer.update({
      where: { id },
      data: {
        status: 'APPROVED',
        approvedAt: new Date(),
        approvedById: userId,
      },
      include: {
        items: { include: { ingredient: { select: { id: true, name: true, unit: true } } } },
      },
    });

    return this.toResponse(updated);
  }

  async receive(
    id: string,
    dto: ReceiveTransferDto,
    destinationBranchId: string,
    userId: string,
    userName: string,
  ): Promise<TransferResponse> {
    const transfer = await this.prisma.transfer.findUnique({
      where: { id },
      include: { items: { include: { ingredient: true } } },
    });
    if (!transfer) throw new NotFoundException('Transfer not found');
    if (transfer.destinationBranchId !== destinationBranchId) {
      throw new Error('Transfer is not destined for this branch');
    }
    if (transfer.status !== 'APPROVED') {
      throw new BadRequestException(`Transfer must be approved before receiving`);
    }
    if (transfer.status === 'RECEIVED') {
      throw new BadRequestException('Transfer already received');
    }

    await this.prisma.$transaction(async (tx) => {
      for (const item of transfer.items) {
        let destIngredient = await tx.ingredient.findFirst({
          where: {
            branchId: destinationBranchId,
            name: item.ingredientName,
          },
        });

        if (!destIngredient) {
          destIngredient = await tx.ingredient.create({
            data: {
              name: item.ingredientName,
              branchId: destinationBranchId,
              unit: item.unit,
              description: item.ingredientName,
              sku: null,
              category: 'INGREDIENTS',
              status: 'ACTIVE',
              stock: new Prisma.Decimal(0),
              minimum: new Prisma.Decimal(5),
              reserved: new Prisma.Decimal(0),
              unitCost: new Prisma.Decimal(0),
            },
          });
        }

        const qty = item.quantity.sub(item.receivedQuantity);
        if (qty.lessThanOrEqualTo(new Prisma.Decimal(0))) continue;

        const prevStock = destIngredient.stock;
        const newStock = prevStock.add(qty);

        await tx.ingredient.update({
          where: { id: destIngredient.id },
          data: { stock: newStock },
        });

        await tx.stockMovement.create({
          data: {
            ingredientId: destIngredient.id,
            branchId: destinationBranchId,
            type: 'TRANSFER_IN',
            quantityChanged: qty,
            previousQuantity: prevStock,
            newQuantity: newStock,
            availableAfter: newStock.sub(destIngredient.reserved),
            reservedAfter: destIngredient.reserved,
            reason: `Transfer ${transfer.transferNumber}: ${dto.reason}`,
            userId,
            userName,
            referenceId: transfer.id,
            referenceType: 'transfer',
          },
        });

        await tx.transferItem.update({
          where: { id: item.id },
          data: {
            receivedQuantity: item.quantity,
          },
        });
      }

      await tx.transfer.update({
        where: { id },
        data: {
          status: 'RECEIVED',
          receivedAt: new Date(),
          receivedById: userId,
        },
      });
    });

    return this.findOne(id);
  }

  async cancel(
    id: string,
    branchId: string,
  ): Promise<TransferResponse> {
    const transfer = await this.prisma.transfer.findUnique({
      where: { id },
    });
    if (!transfer) throw new NotFoundException('Transfer not found');
    if (transfer.sourceBranchId !== branchId && transfer.destinationBranchId !== branchId) {
      throw new Error('Transfer does not belong to this branch');
    }
    if (transfer.status === 'RECEIVED') {
      throw new BadRequestException('Cannot cancel a received transfer');
    }

    const updated = await this.prisma.transfer.update({
      where: { id },
      data: { status: 'CANCELLED' },
      include: {
        items: { include: { ingredient: { select: { id: true, name: true, unit: true } } } },
      },
    });

    return this.toResponse(updated);
  }

  private toResponse(transfer: any): TransferResponse {
    return {
      id: transfer.id,
      transferNumber: transfer.transferNumber,
      sourceBranchId: transfer.sourceBranchId,
      destinationBranchId: transfer.destinationBranchId,
      status: transfer.status,
      notes: transfer.notes,
      createdById: transfer.createdById,
      createdByName: transfer.createdByName,
      createdAt: transfer.createdAt.toISOString(),
      updatedAt: transfer.updatedAt.toISOString(),
      approvedAt: transfer.approvedAt?.toISOString() ?? null,
      approvedById: transfer.approvedById,
      receivedAt: transfer.receivedAt?.toISOString() ?? null,
      receivedById: transfer.receivedById,
      items: transfer.items.map((item: any) => ({
        id: item.id,
        ingredientId: item.ingredientId,
        ingredientName: item.ingredientName,
        unit: item.unit,
        quantity: item.quantity.toNumber(),
        receivedQuantity: item.receivedQuantity.toNumber(),
      })),
    };
  }
}