import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateTicketDto, CreateTicketItemDto, UpdateTicketDto, UpdateTicketItemDto } from './dto/ticket.dto.js';
import {
  KitchenTicket,
  TicketItem,
  TicketStatus,
  TicketItemStatus,
} from '@prisma/client-kitchen';

export interface TicketItemResponse {
  id: string;
  ticketId: string;
  foodId: string;
  foodName: string;
  quantity: number;
  unitPrice: number;
  stationId: string | null;
  status: TicketItemStatus;
  modifiers: any;
  notes: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TicketResponse {
  id: string;
  orderId: string;
  orderNumber: number;
  branchId: string;
  tableId: string | null;
  tableNumber: number | null;
  status: TicketStatus;
  priority: number;
  notes: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: TicketItemResponse[];
}

@Injectable()
export class TicketsService {
  constructor(private readonly prisma: PrismaService) {}

  private toTicketResponse(ticket: KitchenTicket & { items: TicketItem[] }): TicketResponse {
    return {
      id: ticket.id,
      orderId: ticket.orderId,
      orderNumber: ticket.orderNumber,
      branchId: ticket.branchId,
      tableId: ticket.tableId,
      tableNumber: ticket.tableNumber,
      status: ticket.status,
      priority: ticket.priority,
      notes: ticket.notes,
      startedAt: ticket.startedAt?.toISOString() ?? null,
      completedAt: ticket.completedAt?.toISOString() ?? null,
      createdAt: ticket.createdAt.toISOString(),
      updatedAt: ticket.updatedAt.toISOString(),
      items: ticket.items.map(this.toItemResponse),
    };
  }

  private toItemResponse(item: TicketItem): TicketItemResponse {
    return {
      id: item.id,
      ticketId: item.ticketId,
      foodId: item.foodId,
      foodName: item.foodName,
      quantity: item.quantity,
      unitPrice: item.unitPrice.toNumber(),
      stationId: item.stationId,
      status: item.status,
      modifiers: item.modifiers,
      notes: item.notes,
      startedAt: item.startedAt?.toISOString() ?? null,
      completedAt: item.completedAt?.toISOString() ?? null,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    };
  }

  async findAll(
    branchId: string,
    page = 1,
    limit = 20,
    status?: TicketStatus,
    tableId?: string,
  ): Promise<{ data: TicketResponse[]; meta: any }> {
    const skip = (page - 1) * limit;
    const where: any = { branchId };
    if (status) where.status = status;
    if (tableId) where.tableId = tableId;

    const [tickets, total] = await this.prisma.$transaction([
      this.prisma.kitchenTicket.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
        include: { items: true },
      }),
      this.prisma.kitchenTicket.count({ where }),
    ]);

    return {
      data: tickets.map(this.toTicketResponse),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string, branchId: string): Promise<TicketResponse | null> {
    const ticket = await this.prisma.kitchenTicket.findFirst({
      where: { id, branchId },
      include: { items: { include: { station: true } } },
    });
    return ticket ? this.toTicketResponse(ticket) : null;
  }

  async findByOrderId(orderId: string, branchId: string): Promise<TicketResponse | null> {
    const ticket = await this.prisma.kitchenTicket.findFirst({
      where: { orderId, branchId },
      include: { items: true },
    });
    return ticket ? this.toTicketResponse(ticket) : null;
  }

  async findByStation(
    branchId: string,
    stationId: string,
    status?: TicketItemStatus,
  ): Promise<TicketItemResponse[]> {
    const items = await this.prisma.ticketItem.findMany({
      where: {
        stationId,
        ticket: { branchId },
        ...(status && { status }),
      },
      include: { ticket: true, station: true },
      orderBy: [{ ticket: { priority: 'desc' } }, { ticket: { createdAt: 'asc' } }],
    });
    return items.map(this.toItemResponse);
  }

  async create(branchId: string, dto: CreateTicketDto): Promise<TicketResponse> {
    // Check if ticket already exists for this order
    const existing = await this.prisma.kitchenTicket.findUnique({
      where: { orderId: dto.orderId },
    });
    if (existing) {
      throw new BadRequestException('Ticket already exists for this order');
    }

    // Validate station IDs exist and belong to branch
    for (const item of dto.items) {
      if (item.stationId) {
        const station = await this.prisma.kitchenStation.findFirst({
          where: { id: item.stationId, branchId },
        });
        if (!station) {
          throw new BadRequestException(`Station ${item.stationId} not found in this branch`);
        }
      }
    }

    const ticket = await this.prisma.kitchenTicket.create({
      data: {
        branchId,
        orderId: dto.orderId,
        orderNumber: dto.orderNumber,
        tableId: dto.tableId,
        tableNumber: dto.tableNumber,
        priority: dto.priority ?? 0,
        notes: dto.notes,
        items: {
          create: dto.items.map((item) => ({
            foodId: item.foodId,
            foodName: item.foodName,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            status: item.status ?? TicketItemStatus.PENDING,
            modifiers: (item.modifiers ?? []) as any,
            stationId: item.stationId,
          })),
        },
      },
      include: { items: true },
    });

    return this.toTicketResponse(ticket);
  }

  async update(id: string, branchId: string, dto: UpdateTicketDto): Promise<TicketResponse> {
    const ticket = await this.prisma.kitchenTicket.findFirst({
      where: { id, branchId },
    });
    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }

    const now = new Date();
    const data: any = {};

    if (dto.status) {
      data.status = dto.status;
      if (dto.status === 'IN_PROGRESS' && !ticket.startedAt) {
        data.startedAt = now;
      }
      if ((dto.status === 'READY' || dto.status === 'SERVED') && !ticket.completedAt) {
        data.completedAt = now;
      }
    }

    if (dto.priority !== undefined) data.priority = dto.priority;
    if (dto.notes !== undefined) data.notes = dto.notes;

    const updated = await this.prisma.kitchenTicket.update({
      where: { id },
      data,
      include: { items: true },
    });

    return this.toTicketResponse(updated);
  }

  async updateItem(
    ticketId: string,
    itemId: string,
    branchId: string,
    dto: UpdateTicketItemDto,
  ): Promise<TicketItemResponse> {
    const item = await this.prisma.ticketItem.findFirst({
      where: { id: itemId, ticketId, ticket: { branchId } },
    });
    if (!item) {
      throw new NotFoundException('Ticket item not found');
    }

    const now = new Date();
    const data: any = {};

    if (dto.status) {
      data.status = dto.status;
      if (dto.status === 'IN_PROGRESS' && !item.startedAt) {
        data.startedAt = now;
      }
      if (dto.status === 'READY' && !item.completedAt) {
        data.completedAt = now;
      }
      if (dto.status === 'CANCELLED') {
        data.completedAt = now;
      }
    }

    if (dto.modifiers !== undefined) data.modifiers = dto.modifiers;
    if (dto.stationId !== undefined) data.stationId = dto.stationId;
    if (dto.notes !== undefined) data.notes = dto.notes;

    const updated = await this.prisma.ticketItem.update({
      where: { id: itemId },
      data,
      include: { station: true },
    });

    return this.toItemResponse(updated);
  }

  async startTicket(id: string, branchId: string): Promise<TicketResponse> {
    return this.update(id, branchId, { status: 'IN_PROGRESS' });
  }

  async completeTicket(id: string, branchId: string): Promise<TicketResponse> {
    return this.update(id, branchId, { status: 'READY' });
  }

  async serveTicket(id: string, branchId: string): Promise<TicketResponse> {
    return this.update(id, branchId, { status: 'SERVED' });
  }

  async cancelTicket(id: string, branchId: string): Promise<TicketResponse> {
    return this.update(id, branchId, { status: 'CANCELLED' });
  }

  async startItem(ticketId: string, itemId: string, branchId: string): Promise<TicketItemResponse> {
    return this.updateItem(ticketId, itemId, branchId, { status: 'IN_PROGRESS' });
  }

  async completeItem(ticketId: string, itemId: string, branchId: string): Promise<TicketItemResponse> {
    return this.updateItem(ticketId, itemId, branchId, { status: 'READY' });
  }

  async cancelItem(ticketId: string, itemId: string, branchId: string): Promise<TicketItemResponse> {
    return this.updateItem(ticketId, itemId, branchId, { status: 'CANCELLED' });
  }
}