import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TableStatus } from '@prisma/client-catalog';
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
  name: table.name,
  seats: table.seats,
  status: String(table.status ?? 'AVAILABLE').toLowerCase(),
  section: table.section ?? undefined,
  activeOrderId: table.activeOrderId ?? undefined,
  heldUntil: table.heldUntil?.toISOString?.() ?? table.heldUntil ?? undefined,
});

@Injectable()
export class TablesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: TransactionalOutbox,
  ) {}

  async findAll() {
    const tables = await this.prisma.restaurantTable.findMany({
      orderBy: [{ name: 'asc' }],
    });
    return tables.map(toTableResponse);
  }

  async findOne(id: string) {
    const table = await this.prisma.restaurantTable.findUnique({ where: { id } });
    if (!table) throw new NotFoundException('Table not found');
    return toTableResponse(table);
  }

  async create(dto: CreateTableDto) {
    try {
      const table = await this.prisma.restaurantTable.create({
        data: {
          name: dto.name,
          seats: dto.seats,
          section: dto.section ?? 'Main Dining',
          status: dto.status ?? TableStatus.AVAILABLE,
        },
      });
      return toTableResponse(table);
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException(`Table "${dto.name}" already exists`);
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateTableDto) {
    const existing = await this.prisma.restaurantTable.findUnique({ where: { id } });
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
        throw new ConflictException(`Table "${dto.name}" already exists`);
      }
      throw error;
    }
  }

  async updateStatus(id: string, dto: UpdateTableStatusDto, actorId: string) {
    const existing = await this.prisma.restaurantTable.findUnique({ where: { id } });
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
            branchId: null,
          },
          occurredAt: new Date().toISOString(),
          correlationId: actorId,
          branchId: null,
        },
        tx,
      );

      return table;
    });

    return toTableResponse(updated);
  }

  async remove(id: string) {
    const existing = await this.prisma.restaurantTable.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Table not found');
    if (existing.activeOrderId) {
      throw new ConflictException('Cannot delete a table with an active order');
    }
    await this.prisma.restaurantTable.delete({ where: { id } });
  }

  async findAvailableForParty(partySize: number) {
    const now = new Date();
    const candidates = await this.prisma.restaurantTable.findMany({
      where: {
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
