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
import { CreatePurchaseOrderDto } from './dto/create-purchase-order.dto.js';
import { ReceivePurchaseOrderDto } from './dto/receive-purchase-order.dto.js';
import { StockService } from '../stock/stock.service.js';

export interface PurchaseOrderResponse {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  branchId: string;
  status: string;
  expectedDate: string | null;
  receivedDate: string | null;
  notes: string | null;
  totalCost: number;
  createdById: string | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
  items: PurchaseOrderItemResponse[];
}

export interface PurchaseOrderItemResponse {
  id: string;
  ingredientId: string;
  ingredientName: string;
  unit: string;
  quantity: number;
  unitCost: number;
  receivedQuantity: number;
}

@Injectable()
export class PurchaseOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: TransactionalOutbox,
    private readonly stockService: StockService,
  ) {}

  async findAll(branchId?: string): Promise<PurchaseOrderResponse[]> {
    const where = branchId ? { branchId } : {};
    const orders = await this.prisma.purchaseOrder.findMany({
      where,
      include: {
        supplier: { select: { id: true, name: true } },
        items: { include: { ingredient: { select: { id: true, name: true, unit: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return orders.map((o) => this.toResponse(o));
  }

  async findOne(id: string): Promise<PurchaseOrderResponse> {
    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: {
        supplier: { select: { id: true, name: true } },
        items: { include: { ingredient: { select: { id: true, name: true, unit: true } } } },
      },
    });
    if (!order) throw new NotFoundException('Purchase order not found');
    return this.toResponse(order);
  }
﻿

  async create(
    dto: CreatePurchaseOrderDto,
    branchId: string,
    userId: string,
    userName: string,
  ): Promise<PurchaseOrderResponse> {
    const supplier = await this.prisma.supplier.findUnique({
      where: { id: dto.supplierId },
    });
    if (!supplier) throw new NotFoundException('Supplier not found');

    const poNumber = `PO-${Date.now().toString(36).toUpperCase()}`;

    let totalCost = new Prisma.Decimal(0);

    const order = await this.prisma.$transaction(async (tx) => {
      const created = await tx.purchaseOrder.create({
        data: {
          poNumber,
          supplierId: dto.supplierId,
          branchId,
          status: 'PENDING',
          expectedDate: dto.expectedDate ? new Date(dto.expectedDate) : null,
          notes: dto.notes ?? null,
          createdById: userId,
          createdByName: userName,
          totalCost: new Prisma.Decimal(0),
        },
      });

      for (const item of dto.items) {
        const ingredient = await tx.ingredient.findUnique({
          where: { id: item.ingredientId },
        });
        if (!ingredient) {
          throw new NotFoundException(`Ingredient ${item.ingredientId} not found`);
        }

        const itemCost = new Prisma.Decimal(item.unitCost).mul(new Prisma.Decimal(item.quantity));
        totalCost = totalCost.add(itemCost);

        await tx.purchaseOrderItem.create({
          data: {
            purchaseOrderId: created.id,
            ingredientId: item.ingredientId,
            ingredientName: item.ingredientName,
            unit: item.unit,
            quantity: new Prisma.Decimal(item.quantity),
            unitCost: new Prisma.Decimal(item.unitCost),
            receivedQuantity: new Prisma.Decimal(0),
            branchId,
          },
        });
      }

      return created;
    });

    await this.prisma.purchaseOrder.update({
      where: { id: order.id },
      data: { totalCost },
    });

    return this.findOne(order.id);
  }
  async receive(
    id: string,
    dto: ReceivePurchaseOrderDto,
    branchId: string,
    userId: string,
    userName: string,
  ): Promise<PurchaseOrderResponse> {
    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: { items: { include: { ingredient: true } } },
    });
    if (!order) throw new NotFoundException('Purchase order not found');
    if (order.branchId !== branchId) {
      throw new Error('Purchase order does not belong to this branch');
    }
    if (order.status === 'RECEIVED') {
      throw new BadRequestException('Purchase order already received');
    }

    await this.prisma.$transaction(async (tx) => {
      for (const item of order.items) {
        const ingredient = item.ingredient;
        if (!ingredient) continue;

        const qty = item.quantity.sub(item.receivedQuantity);
        if (qty.lessThanOrEqualTo(new Prisma.Decimal(0))) continue;

        const prevStock = ingredient.stock;
        const newStock = prevStock.add(qty);

        await tx.ingredient.update({
          where: { id: item.ingredientId },
          data: { stock: newStock },
        });

        await tx.stockMovement.create({
          data: {
            ingredientId: item.ingredientId,
            branchId,
            type: 'RECEIVE',
            quantityChanged: qty,
            previousQuantity: prevStock,
            newQuantity: newStock,
            availableAfter: newStock.sub(ingredient.reserved),
            reservedAfter: ingredient.reserved,
            reason: `Purchase order ${order.poNumber}: ${dto.reason}`,
            userId,
            userName,
            referenceId: order.id,
            referenceType: 'purchase-order',
          },
        });

        await tx.purchaseOrderItem.update({
          where: { id: item.id },
          data: {
            receivedQuantity: item.quantity,
          },
        });
      }

      await tx.purchaseOrder.update({
        where: { id },
        data: {
          status: 'RECEIVED',
          receivedDate: new Date(),
        },
      });
    });

    return this.findOne(id);
  }

  async updateStatus(
    id: string,
    status: string,
    branchId: string,
  ): Promise<PurchaseOrderResponse> {
    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id },
    });
    if (!order) throw new NotFoundException('Purchase order not found');
    if (order.branchId !== branchId) {
      throw new Error('Purchase order does not belong to this branch');
    }

    const updated = await this.prisma.purchaseOrder.update({
      where: { id },
      data: { status },
      include: {
        supplier: { select: { id: true, name: true } },
        items: { include: { ingredient: { select: { id: true, name: true, unit: true } } } },
      },
    });

    return this.toResponse(updated);
  }

  private toResponse(order: any): PurchaseOrderResponse {
    return {
      id: order.id,
      poNumber: order.poNumber,
      supplierId: order.supplierId,
      supplierName: order.supplier?.name ?? '',
      branchId: order.branchId,
      status: order.status,
      expectedDate: order.expectedDate?.toISOString() ?? null,
      receivedDate: order.receivedDate?.toISOString() ?? null,
      notes: order.notes,
      totalCost: order.totalCost.toNumber(),
      createdById: order.createdById,
      createdByName: order.createdByName,
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
      items: order.items.map((item: any) => ({
        id: item.id,
        ingredientId: item.ingredientId,
        ingredientName: item.ingredientName,
        unit: item.unit,
        quantity: item.quantity.toNumber(),
        unitCost: item.unitCost.toNumber(),
        receivedQuantity: item.receivedQuantity.toNumber(),
      })),
    };
  }
}