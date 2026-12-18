import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, Prisma } from '@prisma/client-order';
import { PrismaService } from '../prisma/prisma.service.js';
import { IdentityClient } from '../clients/identity-client.js';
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
}

const FULFILLED_STATUSES: OrderStatus[] = [
  OrderStatus.COMPLETED,
  OrderStatus.DELIVERED,
  OrderStatus.SERVED,
  OrderStatus.PICKED_UP,
];

@Injectable()
export class OrderQueryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly identity: IdentityClient,
  ) {}

  /**
   * Replace the raw handover staff UUID with the staff member's display name,
   * resolved from the identity service (falls back to the stored id).
   */
  async withHandoverStaffName(response: OrderResponse): Promise<OrderResponse> {
    const staffId = response.handover?.staffId;
    if (staffId) {
      const name = await this.identity.getContactName(staffId);
      if (name) {
        response.handover!.staffName = name;
      }
    }
    return response;
  }

  async findAll(
    actor: Actor,
    params: { page?: number; limit?: number; status?: string },
  ): Promise<PaginatedOrdersResponse> {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params.limit ?? 20));
    const skip = (page - 1) * pageSize;

    const where: Prisma.OrderWhereInput = {};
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

    const items = await Promise.all(
      orders.map((order) => this.withHandoverStaffName(toOrderResponse(order))),
    );
    return {
      items,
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
    return Promise.all(
      orders.map((order) => this.withHandoverStaffName(toOrderResponse(order))),
    );
  }

  async findMyCompletedItems(customerId: string) {
    const orders = await this.prisma.order.findMany({
      where: { customerId, status: { in: FULFILLED_STATUSES } },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });
    return orders.flatMap((order) =>
      order.items.map((item) => ({
        orderId: order.id,
        orderItemId: item.id,
        foodId: item.foodId,
      })),
    );
  }

  async findOne(id: string, actor: Actor): Promise<OrderResponse> {
    const order = await this.findRecord(id, actor);
    if (actor.role === 'CUSTOMER' && order.customerId !== actor.id) {
      throw new ForbiddenException('You can only view your own orders');
    }
    return this.withHandoverStaffName(toOrderResponse(order));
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
}
