import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TableStatus } from '@prisma/client';
import { EVENT_NAMES } from '@app/contracts/events.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isPrismaError } from '../common/prisma-errors.js';
import {
  CreateTableDto,
  UpdateTableDto,
  UpdateTableStatusDto,
} from './dto/table.dto.js';

export const toTableResponse = (table: any) => ({
  id: table.id,
  branchId: table.branchId,
  name: table.name,
  seats: table.seats,
  status: String(table.status ?? 'AVAILABLE').toLowerCase(),
  section: table.section ?? undefined,
  activeOrderId: table.activeOrderId ?? undefined,
  heldUntil: table.heldUntil?.toISOString?.() ?? undefined,
});

@Injectable()
export class TablesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: TransactionalOutbox,
  ) {}

  async findAll(branchId?: string) {
    const tables = await this.prisma.restaurantTable.findMany({
      where: branchId ? { branchId } : undefined,
      orderBy: [{ name: 'asc' }],
    });
    return tables.map(toTableResponse);
  }

  async create(branchId: string, dto: CreateTableDto) {
    if (!branchId) {
      throw new BadRequestException('branchId is required');
    }

    try {
      const table = await this.prisma.restaurantTable.create({
        data: {
          branchId,
          name: dto.name,
          seats: dto.seats,
          section: dto.section ?? 'Main Dining',
          status: dto.status ?? TableStatus.AVAILABLE,
        },
      });
      return toTableResponse(table);
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException(
          `Table "${dto.name}" already exists in this branch`,
        );
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateTableDto, branchId?: string) {
    const existing = await this.prisma.restaurantTable.findFirst({
      where: { id, ...(branchId ? { branchId } : {}) },
    });
    if (!existing) throw new NotFoundException('Table not found');

    try {
      const updated = await this.prisma.restaurantTable.update({
        where: { id },
        data: {
          ...(dto.name !== undefined && { name: dto.name }),
          ...(dto.seats !== undefined && { seats: dto.seats }),
          ...(dto.section !== undefined && { section: dto.section }),
          ...(dto.status !== undefined && { status: dto.status }),
        },
      });
      return toTableResponse(updated);
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException(
          `Table "${dto.name}" already exists in this branch`,
        );
      }
      throw error;
    }
  }

  async updateStatus(
    id: string,
    dto: UpdateTableStatusDto,
    actorId: string,
    branchId?: string,
  ) {
    const existing = await this.prisma.restaurantTable.findFirst({
      where: { id, ...(branchId ? { branchId } : {}) },
    });
    if (!existing) throw new NotFoundException('Table not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      const table = await tx.restaurantTable.update({
        where: { id },
        data: {
          status: dto.status,
          ...(dto.status === TableStatus.AVAILABLE ||
          dto.status === TableStatus.FREE
            ? { heldUntil: null, activeOrderId: null }
            : {}),
        },
      });

      await this.outbox.save(
        {
          type: EVENT_NAMES.TABLE_STATUS_CHANGED,
          version: 1,
          data: {
            tableId: table.id,
            tableName: table.name,
            status: table.status,
            branchId: table.branchId,
          },
          occurredAt: new Date().toISOString(),
          correlationId: actorId,
          branchId: table.branchId,
        },
        tx,
      );

      return table;
    });

    return toTableResponse(updated);
  }

  async remove(id: string, branchId?: string) {
    const existing = await this.prisma.restaurantTable.findFirst({
      where: { id, ...(branchId ? { branchId } : {}) },
    });
    if (!existing) throw new NotFoundException('Table not found');
    if (existing.activeOrderId) {
      throw new ConflictException(
        'Cannot delete a table with an active order',
      );
    }

    await this.prisma.restaurantTable.delete({ where: { id } });
  }

  async findAvailableForParty(branchId: string, partySize: number) {
    const now = new Date();
    const candidates = await this.prisma.restaurantTable.findMany({
      where: {
        branchId,
        seats: { gte: partySize },
        OR: [
          { status: TableStatus.AVAILABLE },
          { status: TableStatus.FREE },
          {
            status: TableStatus.RESERVED,
            heldUntil: { lt: now },
            activeOrderId: null,
          },
        ],
      },
      orderBy: [{ seats: 'asc' }, { name: 'asc' }],
    });

    const best = candidates[0];
    if (!best) {
      throw new BadRequestException(
        `No available table for a party of ${partySize}`,
      );
    }
    return best;
  }
}
