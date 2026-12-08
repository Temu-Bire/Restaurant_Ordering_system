import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  orderInclude,
  OrderRecord,
  OrderResponse,
  toOrderResponse,
} from './dto/order-response.js';

export interface PaginatedOrdersResponse {
  items: OrderResponse[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface Actor {
  id: string;
  role: string;
  globalRole?: string;
  branchMemberships?: Array<{ branchId: string; role: string; isDefault?: boolean }>;
}

@Injectable()
export class OrderQueryService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    actor: Actor,
    params: { page?: number; limit?: number; status?: string; branchId?: string },
  ): Promise<PaginatedOrdersResponse> {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params.limit ?? 20));
    const skip = (page - 1) * pageSize;

    const branchId = this.resolveBranchId(actor, params.branchId);
    const where: Prisma.OrderWhereInput = {};
    if (branchId) {
      where.branchId = branchId;
    }
    if (params.status) {
      const apiStatus = params.status.toUpperCase() as OrderStatus;
      if (Object.values(OrderStatus).includes(apiStatus)) {
        where.status = apiStatus;
      }
    }

    const [total, orders] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        include: orderInclude,
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
    ]);

    return {
      items: orders.map(toOrderResponse),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize) || 1,
    };
  }

  async findMine(customerId: string): Promise<OrderResponse[]> {
    const orders = await this.prisma.order.findMany({
      where: { customerId },
      include: orderInclude,
      orderBy: { createdAt: 'desc' },
    });
    return orders.map(toOrderResponse);
  }

  async findOne(id: string, actor: Actor): Promise<OrderResponse> {
    const order = await this.findRecord(id, actor);
    if (actor.role === 'CUSTOMER' && order.customerId !== actor.id) {
      throw new ForbiddenException('You can only view your own orders');
    }
    return toOrderResponse(order);
  }

  private buildIdFilter(id: string): Prisma.OrderWhereInput {
    const codeMatch = /^ORD-(\d+)$/i.exec(id.trim());
    if (codeMatch) {
      return { number: parseInt(codeMatch[1], 10) };
    }
    return { id };
  }

  async findRecord(id: string, actor: Actor): Promise<OrderRecord> {
    const order = await this.prisma.order.findFirst({
      where: {
        ...this.buildIdFilter(id),
        ...(actor.role === 'CUSTOMER' ? { customerId: actor.id } : {}),
        ...(this.branchFilter(actor) ? { branchId: this.branchFilter(actor)! } : {}),
      },
      include: orderInclude,
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async findRecordForCustomer(id: string, customerId: string): Promise<OrderRecord> {
    const order = await this.prisma.order.findFirst({
      where: {
        ...this.buildIdFilter(id),
        customerId,
      },
      include: orderInclude,
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  private resolveBranchId(actor: Actor, headerBranchId?: string): string | null {
    if (headerBranchId) {
      return headerBranchId;
    }
    if (actor.role === 'CUSTOMER') {
      return null;
    }
    if (
      actor.globalRole === 'SUPER_ADMIN' ||
      actor.globalRole === 'HQ_MANAGER'
    ) {
      return null;
    }
    const defaultMembership = actor.branchMemberships?.find((m) => m.isDefault);
    return defaultMembership?.branchId ?? null;
  }

  private branchFilter(actor: Actor): string | null {
    if (
      actor.globalRole === 'SUPER_ADMIN' ||
      actor.globalRole === 'HQ_MANAGER'
    ) {
      return null;
    }
    if (actor.role === 'CUSTOMER') {
      return null;
    }
    const defaultMembership = actor.branchMemberships?.find((m) => m.isDefault);
    return defaultMembership?.branchId ?? null;
  }
}
