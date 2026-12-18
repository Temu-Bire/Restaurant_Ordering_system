import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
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
  private readonly logger = new Logger(TicketsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: TransactionalOutbox,
  ) {}

  private toTicketResponse(ticket: KitchenTicket & { items: TicketItem[] }): TicketResponse {
    return {
      id: ticket.id,
      orderId: ticket.orderId,
      orderNumber: ticket.orderNumber,
      tableId: ticket.tableId,
      tableNumber: ticket.tableNumber,
      status: ticket.status,
      priority: ticket.priority,
      notes: ticket.notes,
      startedAt: ticket.startedAt?.toISOString() ?? null,
      completedAt: ticket.completedAt?.toISOString() ?? null,
      createdAt: ticket.createdAt.toISOString(),
      updatedAt: ticket.updatedAt.toISOString(),
      items: ticket.items.map((item) => this.toItemResponse(item)),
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
    page = 1,
    limit = 20,
    status?: TicketStatus,
    tableId?: string,
  ): Promise<{ data: TicketResponse[]; meta: any }> {
    const skip = (page - 1) * limit;
    const where: any = {};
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
      data: tickets.map((t) => this.toTicketResponse(t)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string): Promise<TicketResponse | null> {
    const ticket = await this.prisma.kitchenTicket.findFirst({
      where: { id },
      include: { items: { include: { station: true } } },
    });
    return ticket ? this.toTicketResponse(ticket) : null;
  }

  async findByOrderId(orderId: string): Promise<TicketResponse | null> {
    const ticket = await this.prisma.kitchenTicket.findFirst({
      where: { orderId },
      include: { items: true },
    });
    return ticket ? this.toTicketResponse(ticket) : null;
  }

  async findByStation(
    stationId: string,
    status?: TicketStatus,
  ): Promise<TicketResponse[]> {
    const where: any = {
      items: { some: { stationId } },
    };
    if (status) where.status = status;

    const tickets = await this.prisma.kitchenTicket.findMany({
      where,
      include: { items: true },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    });
    return tickets.map((t) => this.toTicketResponse(t));
  }

  async create(dto: CreateTicketDto): Promise<TicketResponse> {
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
          where: { id: item.stationId },
        });
        if (!station) {
          throw new BadRequestException(`Station ${item.stationId} not found`);
        }
      }
    }

    const ticket = await this.prisma.$transaction(async (tx) => {
      const created = await tx.kitchenTicket.create({
        data: {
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

      await this.outbox.save(
        {
          type: EVENT_NAMES.KITCHEN_TICKET_CREATED,
          version: 1,
          data: {
            ticketId: created.id,
            orderId: created.orderId,
            orderNumber: created.orderNumber,
            tableId: created.tableId ?? undefined,
            tableLabel: created.tableNumber ? `Table ${created.tableNumber}` : undefined,
            type: 'DINE_IN',
            items: created.items.map((item) => ({
              ticketItemId: item.id,
              foodId: item.foodId,
              name: item.foodName,
              quantity: item.quantity,
            })),
            createdAt: created.createdAt.toISOString(),
          },
          occurredAt: new Date().toISOString(),
          correlationId: created.orderId,
        },
        tx,
      );

      return created;
    });

    return this.toTicketResponse(ticket);
  }

  async update(id: string, dto: UpdateTicketDto): Promise<TicketResponse> {
    const ticket = await this.prisma.kitchenTicket.findFirst({
      where: { id },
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

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.status === 'IN_PROGRESS') {
        await tx.ticketItem.updateMany({
          where: { ticketId: id, status: TicketItemStatus.PENDING },
          data: { status: TicketItemStatus.IN_PROGRESS, startedAt: now },
        });
      } else if (dto.status === 'READY') {
        await tx.ticketItem.updateMany({
          where: {
            ticketId: id,
            status: { in: [TicketItemStatus.PENDING, TicketItemStatus.IN_PROGRESS] },
          },
          data: { status: TicketItemStatus.READY, completedAt: now },
        });
      } else if (dto.status === 'CANCELLED') {
        await tx.ticketItem.updateMany({
          where: {
            ticketId: id,
            status: { in: [TicketItemStatus.PENDING, TicketItemStatus.IN_PROGRESS] },
          },
          data: { status: TicketItemStatus.CANCELLED, completedAt: now },
        });
      }

      const result = await tx.kitchenTicket.update({
        where: { id },
        data,
        include: { items: true },
      });

      if (result.status === 'IN_PROGRESS' && ticket.status !== 'IN_PROGRESS') {
        await this.outbox.save(
          {
            type: EVENT_NAMES.KITCHEN_PREPARATION_UPDATED,
            version: 1,
            data: {
              ticketId: result.id,
              orderId: result.orderId,
              orderNumber: result.orderNumber,
              status: result.status,
              updatedAt: (result.startedAt ?? now).toISOString(),
            },
            occurredAt: new Date().toISOString(),
            correlationId: result.orderId,
          },
          tx,
        );
      }

      if (result.status === 'READY' && ticket.status !== 'READY') {
        await this.outbox.save(
          {
            type: EVENT_NAMES.KITCHEN_TICKET_READY,
            version: 1,
            data: {
              ticketId: result.id,
              orderId: result.orderId,
              orderNumber: result.orderNumber,
              tableId: result.tableId ?? undefined,
              tableLabel: result.tableNumber ? `Table ${result.tableNumber}` : undefined,
              type: 'DINE_IN',
              items: result.items.map((item) => ({
                ticketItemId: item.id,
                foodId: item.foodId,
                name: item.foodName,
                quantity: item.quantity,
              })),
              readyAt: (result.completedAt ?? now).toISOString(),
            },
            occurredAt: new Date().toISOString(),
            correlationId: result.orderId,
          },
          tx,
        );
      }

      return result;
    });

    return this.toTicketResponse(updated);
  }

  async updateItem(
    ticketId: string,
    itemId: string,
    dto: UpdateTicketItemDto,
  ): Promise<TicketItemResponse> {
    const item = await this.prisma.ticketItem.findFirst({
      where: { id: itemId, ticketId },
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

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.ticketItem.update({
        where: { id: itemId },
        data,
        include: { station: true },
      });

      const parentTicket = await tx.kitchenTicket.findUnique({
        where: { id: ticketId },
        include: { items: true },
      });

      if (dto.status && dto.status !== item.status) {
        await this.outbox.save(
          {
            type: EVENT_NAMES.KITCHEN_TICKET_ITEM_STATUS_CHANGED,
            version: 1,
            data: {
              ticketId,
              ticketItemId: result.id,
              orderId: parentTicket?.orderId,
              status: result.status,
              changedAt: now.toISOString(),
            },
            occurredAt: new Date().toISOString(),
            correlationId: parentTicket?.orderId ?? ticketId,
          },
          tx,
        );
      }

      if (parentTicket) {
        const activeItems = parentTicket.items.filter(
          (i) => i.status !== TicketItemStatus.CANCELLED,
        );
        const allReady =
          activeItems.length > 0 &&
          activeItems.every((i) => i.status === TicketItemStatus.READY);

        if (allReady && parentTicket.status !== TicketStatus.READY && parentTicket.status !== TicketStatus.SERVED) {
          const updatedTicket = await tx.kitchenTicket.update({
            where: { id: ticketId },
            data: {
              status: TicketStatus.READY,
              startedAt: parentTicket.startedAt ?? now,
              completedAt: parentTicket.completedAt ?? now,
            },
            include: { items: true },
          });
          await this.outbox.save(
            {
              type: EVENT_NAMES.KITCHEN_TICKET_READY,
              version: 1,
              data: {
                ticketId: updatedTicket.id,
                orderId: updatedTicket.orderId,
                orderNumber: updatedTicket.orderNumber,
                tableId: updatedTicket.tableId ?? undefined,
                tableLabel: updatedTicket.tableNumber
                  ? `Table ${updatedTicket.tableNumber}`
                  : undefined,
                type: 'DINE_IN',
                items: updatedTicket.items.map((it) => ({
                  ticketItemId: it.id,
                  foodId: it.foodId,
                  name: it.foodName,
                  quantity: it.quantity,
                })),
                readyAt: (updatedTicket.completedAt ?? now).toISOString(),
              },
              occurredAt: new Date().toISOString(),
              correlationId: updatedTicket.orderId,
            },
            tx,
          );
        } else if (
          dto.status === TicketItemStatus.IN_PROGRESS &&
          parentTicket.status === TicketStatus.PENDING
        ) {
          const updatedTicket = await tx.kitchenTicket.update({
            where: { id: ticketId },
            data: {
              status: TicketStatus.IN_PROGRESS,
              startedAt: parentTicket.startedAt ?? now,
            },
          });
          await this.outbox.save(
            {
              type: EVENT_NAMES.KITCHEN_PREPARATION_UPDATED,
              version: 1,
              data: {
                ticketId: updatedTicket.id,
                orderId: updatedTicket.orderId,
                orderNumber: updatedTicket.orderNumber,
                status: updatedTicket.status,
                updatedAt: now.toISOString(),
              },
              occurredAt: new Date().toISOString(),
              correlationId: updatedTicket.orderId,
            },
            tx,
          );
        }
      }

      return result;
    });

    return this.toItemResponse(updated);
  }

  async startTicket(id: string): Promise<TicketResponse> {
    return this.update(id, { status: 'IN_PROGRESS' });
  }

  async completeTicket(id: string): Promise<TicketResponse> {
    return this.update(id, { status: 'READY' });
  }

  async serveTicket(id: string): Promise<TicketResponse> {
    return this.update(id, { status: 'SERVED' });
  }

  async cancelTicket(id: string): Promise<TicketResponse> {
    return this.update(id, { status: 'CANCELLED' });
  }

  async startItem(ticketId: string, itemId: string): Promise<TicketItemResponse> {
    return this.updateItem(ticketId, itemId, { status: 'IN_PROGRESS' });
  }

  async completeItem(ticketId: string, itemId: string): Promise<TicketItemResponse> {
    return this.updateItem(ticketId, itemId, { status: 'READY' });
  }

  async cancelItem(ticketId: string, itemId: string): Promise<TicketItemResponse> {
    return this.updateItem(ticketId, itemId, { status: 'CANCELLED' });
  }
}