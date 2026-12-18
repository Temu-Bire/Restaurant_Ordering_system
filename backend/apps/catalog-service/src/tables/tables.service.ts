import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TableStatus, ReservationStatus } from '@prisma/client-catalog';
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
          },
          occurredAt: new Date().toISOString(),
          correlationId: actorId,
        },
        tx,
      );

      return table;
    });

    return toTableResponse(updated);
  }

  /**
   * Order-driven occupancy sync: a confirmed dine-in order occupies its table
   * (status OCCUPIED + activeOrderId), and completing/cancelling releases the
   * table only if the order still owns it. Emits table.status-changed.
   */
  async setOccupancy(id: string, orderId: string, occupied: boolean) {
    const existing = await this.prisma.restaurantTable.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Table not found');

    if (!occupied && existing.activeOrderId && existing.activeOrderId !== orderId) {
      // Another order currently owns this table; ignore a stale release.
      return toTableResponse(existing);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const table = await tx.restaurantTable.update({
        where: { id },
        data: occupied
          ? { status: TableStatus.OCCUPIED, activeOrderId: orderId }
          : { status: TableStatus.AVAILABLE, activeOrderId: null, heldUntil: null },
      });

      // Reservations are created alongside dine-in orders and linked by
      // orderId. Confirm the hold when the order occupies the table and
      // release it when the order completes or is cancelled so the table can
      // be auto-assigned again immediately.
      await tx.reservation.updateMany({
        where: {
          orderId,
          status: occupied
            ? ReservationStatus.PENDING
            : { in: [ReservationStatus.PENDING, ReservationStatus.CONFIRMED] },
        },
        data: {
          status: occupied
            ? ReservationStatus.CONFIRMED
            : ReservationStatus.CANCELLED,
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
            activeOrderId: table.activeOrderId ?? undefined,
          },
          occurredAt: new Date().toISOString(),
          correlationId: orderId,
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

  async findAvailable(
    partySize: number,
    at?: string,
    durationMinutes = 60,
  ) {
    const start = at ? new Date(at) : new Date();
    if (Number.isNaN(start.getTime())) {
      throw new BadRequestException('Invalid reservation timestamp');
    }

    const tables = await this.findSmallestAvailable(
      partySize,
      start,
      durationMinutes,
    );
    return tables.map(toTableResponse);
  }

  /**
   * Returns tables that can seat the party and have no active reservation
   * overlapping the requested window, smallest capacity first. This is the
   * single source of truth for FR-61 (smallest suitable free table).
   */
  async findSmallestAvailable(
    partySize: number,
    start: Date,
    durationMinutes = 60,
  ) {
    const end = new Date(start.getTime() + durationMinutes * 60_000);

    const tables = await this.prisma.restaurantTable.findMany({
      where: {
        seats: { gte: partySize },
        status: { in: [TableStatus.AVAILABLE, TableStatus.FREE] },
      },
      orderBy: [{ seats: 'asc' }, { name: 'asc' }],
    });

    if (tables.length === 0) {
      throw new BadRequestException(
        `No table can seat a party of ${partySize}`,
      );
    }

    const reservations = await this.prisma.reservation.findMany({
      where: {
        tableId: { in: tables.map((table) => table.id) },
        status: {
          in: [ReservationStatus.PENDING, ReservationStatus.CONFIRMED],
        },
        reservationAt: { lt: end },
      },
      select: {
        tableId: true,
        reservationAt: true,
        durationMinutes: true,
      },
    });

    const busyTableIds = new Set(
      reservations
        .filter(
          (reservation) =>
            reservation.reservationAt.getTime() +
              reservation.durationMinutes * 60_000 >
            start.getTime(),
        )
        .map((reservation) => reservation.tableId),
    );

    const freeTables = tables.filter(
      (table) => !busyTableIds.has(table.id),
    );

    if (freeTables.length === 0) {
      throw new ConflictException(
        `No available table for a party of ${partySize} at the requested time`,
      );
    }

    return freeTables;
  }
}
