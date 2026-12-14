import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ReservationStatus } from '@prisma/client-catalog';
import { EVENT_NAMES } from '@app/contracts/events.js';
import { Role } from '@app/contracts/roles.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TablesService } from '../tables/tables.service.js';
import {
  CreateReservationDto,
  UpdateReservationDto,
} from './dto/reservation.dto.js';

export interface ReservationActor {
  id: string;
  globalRole?: string;
  email?: string;
}

const toReservationResponse = (r: any, table?: { name: string; seats: number } | null) => ({
  id: r.id,
  tableId: r.tableId,
  tableName: table?.name,
  tableSeats: table?.seats,
  customerId: r.customerId ?? undefined,
  customerName: r.customerName,
  customerPhone: r.customerPhone ?? undefined,
  partySize: r.partySize,
  reservationAt: r.reservationAt.toISOString(),
  durationMinutes: r.durationMinutes,
  status: String(r.status).toLowerCase(),
  orderId: r.orderId ?? undefined,
  notes: r.notes ?? undefined,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});

@Injectable()
export class ReservationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: TransactionalOutbox,
    private readonly tablesService: TablesService,
  ) {}

  private isReservationConflict(error: unknown): boolean {
    const text =
      error instanceof Error
        ? `${error.message} ${(error as { code?: string }).code ?? ''}`
        : String(error);
    return (
      text.includes('23P01') ||
      text.includes('reservation_no_overlap') ||
      text.toLowerCase().includes('exclusion')
    );
  }

  private isStaffOrAdmin(actor: ReservationActor): boolean {
    return actor.globalRole === Role.ADMIN || actor.globalRole === Role.WAITER;
  }

  private async assertNoConflict(
    tableId: string,
    start: Date,
    durationMinutes: number,
    excludeId?: string,
  ) {
    const end = new Date(start.getTime() + durationMinutes * 60_000);
    const conflicts = await this.prisma.reservation.findMany({
      where: {
        tableId,
        status: { in: [ReservationStatus.PENDING, ReservationStatus.CONFIRMED] },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });

    const overlaps = conflicts.some((r) => {
      const rStart = r.reservationAt.getTime();
      const rEnd = rStart + r.durationMinutes * 60_000;
      return start.getTime() < rEnd && end.getTime() > rStart;
    });

    if (overlaps) {
      throw new ConflictException(
        'This table is already reserved during the selected time window',
      );
    }
  }

  async findAll(actor: ReservationActor, params: { status?: string }) {
    const where: any = {};
    if (!this.isStaffOrAdmin(actor)) {
      where.customerId = actor.id;
    }

    if (params.status) {
      const normalized = params.status.trim().toUpperCase();
      if (normalized in ReservationStatus) {
        where.status = normalized as ReservationStatus;
      }
    }

    const reservations = await this.prisma.reservation.findMany({
      where,
      orderBy: [{ reservationAt: 'asc' }],
    });

    const tableIds = [...new Set(reservations.map((r) => r.tableId))];
    const tables = tableIds.length
      ? await this.prisma.restaurantTable.findMany({
          where: { id: { in: tableIds } },
          select: { id: true, name: true, seats: true },
        })
      : [];
    const tableMap = new Map(tables.map((t) => [t.id, t]));

    return reservations.map((r) =>
      toReservationResponse(r, tableMap.get(r.tableId) ?? null),
    );
  }

  async findOne(id: string, actor: ReservationActor) {
    const reservation = await this.prisma.reservation.findUnique({
      where: { id },
    });
    if (!reservation) throw new NotFoundException('Reservation not found');

    if (!this.isStaffOrAdmin(actor) && reservation.customerId !== actor.id) {
      throw new ForbiddenException('You can only view your own reservations');
    }

    const table = await this.prisma.restaurantTable.findUnique({
      where: { id: reservation.tableId },
      select: { name: true, seats: true },
    });

    return toReservationResponse(reservation, table);
  }

  async create(actor: ReservationActor, dto: CreateReservationDto) {
    const isCustomer = actor.globalRole === Role.CUSTOMER;

    const start = new Date(dto.reservationAt);
    if (Number.isNaN(start.getTime())) {
      throw new BadRequestException('Invalid reservationAt timestamp');
    }
    const durationMinutes = dto.durationMinutes ?? 60;

    const table = dto.tableId
      ? await this.prisma.restaurantTable.findUnique({
          where: { id: dto.tableId },
        })
      : (
          await this.tablesService.findSmallestAvailable(
            dto.partySize,
            start,
            durationMinutes,
          )
        )[0];

    if (!table) {
      throw new NotFoundException('Selected table was not found');
    }
    if (dto.partySize > table.seats) {
      throw new BadRequestException(
        `Party size (${dto.partySize}) exceeds table capacity (${table.seats} seats)`,
      );
    }

    await this.assertNoConflict(table.id, start, durationMinutes);

    const customerId = isCustomer ? actor.id : (dto.customerId ?? null);
    const customerName =
      dto.customerName?.trim() ||
      (isCustomer ? actor.email ?? 'Guest' : 'Guest');

    let reservation: any;
    try {
      reservation = await this.prisma.$transaction(async (tx) => {
        const created = await tx.reservation.create({
          data: {
            tableId: table.id,
            customerId,
            customerName,
            customerPhone: dto.customerPhone,
            partySize: dto.partySize,
            reservationAt: start,
            durationMinutes,
            status: ReservationStatus.PENDING,
            notes: dto.notes,
          },
        });

        await this.outbox.save(
          {
            type: EVENT_NAMES.RESERVATION_CREATED,
            version: 1,
            data: {
              reservationId: created.id,
              tableId: created.tableId,
              customerId: created.customerId,
              customerName: created.customerName,
              partySize: created.partySize,
              reservationAt: created.reservationAt.toISOString(),
            },
            occurredAt: new Date().toISOString(),
            correlationId: actor.id,
          },
          tx,
        );

        return created;
      });
    } catch (error) {
      if (this.isReservationConflict(error)) {
        throw new ConflictException(
          'This table is already reserved during the selected time window',
        );
      }
      throw error;
    }

    return toReservationResponse(reservation, {
      name: table.name,
      seats: table.seats,
    });
  }

  async update(id: string, actor: ReservationActor, dto: UpdateReservationDto) {
    const existing = await this.prisma.reservation.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Reservation not found');

    const isStaff = this.isStaffOrAdmin(actor);
    if (!isStaff && existing.customerId !== actor.id) {
      throw new ForbiddenException('You can only update your own reservations');
    }

    if (
      !isStaff &&
      dto.status &&
      dto.status !== ReservationStatus.CANCELLED
    ) {
      throw new ForbiddenException(
        'Customers can only cancel their own reservations',
      );
    }

    const nextTableId = dto.tableId ?? existing.tableId;
    const nextStart = dto.reservationAt
      ? new Date(dto.reservationAt)
      : existing.reservationAt;
    const nextDuration = dto.durationMinutes ?? existing.durationMinutes;
    const timeChanged =
      dto.tableId !== undefined ||
      dto.reservationAt !== undefined ||
      dto.durationMinutes !== undefined;

    if (timeChanged && dto.status !== ReservationStatus.CANCELLED) {
      const table = await this.prisma.restaurantTable.findUnique({
        where: { id: nextTableId },
      });
      if (!table) throw new NotFoundException('Selected table was not found');
      const partySize = dto.partySize ?? existing.partySize;
      if (partySize > table.seats) {
        throw new BadRequestException(
          `Party size (${partySize}) exceeds table capacity (${table.seats} seats)`,
        );
      }
      await this.assertNoConflict(nextTableId, nextStart, nextDuration, id);
    }

    let updated: any;
    try {
      updated = await this.prisma.$transaction(async (tx) => {
        const row = await tx.reservation.update({
          where: { id },
          data: {
            ...(dto.tableId !== undefined && { tableId: dto.tableId }),
            ...(dto.partySize !== undefined && { partySize: dto.partySize }),
            ...(dto.reservationAt !== undefined && {
              reservationAt: new Date(dto.reservationAt),
            }),
            ...(dto.durationMinutes !== undefined && {
              durationMinutes: dto.durationMinutes,
            }),
            ...(dto.status !== undefined && { status: dto.status }),
            ...(dto.notes !== undefined && { notes: dto.notes }),
            ...(dto.customerName !== undefined && { customerName: dto.customerName }),
            ...(dto.customerPhone !== undefined && { customerPhone: dto.customerPhone }),
          },
        });

        if (dto.status === ReservationStatus.CANCELLED) {
          await this.outbox.save(
            {
              type: EVENT_NAMES.RESERVATION_CANCELLED,
              version: 1,
              data: {
                reservationId: row.id,
                tableId: row.tableId,
                cancelledAt: new Date().toISOString(),
              },
              occurredAt: new Date().toISOString(),
              correlationId: actor.id,
            },
            tx,
          );
        }

        return row;
      });
    } catch (error) {
      if (this.isReservationConflict(error)) {
        throw new ConflictException(
          'This table is already reserved during the selected time window',
        );
      }
      throw error;
    }

    const table = await this.prisma.restaurantTable.findUnique({
      where: { id: updated.tableId },
      select: { name: true, seats: true },
    });

    return toReservationResponse(updated, table);
  }

  async cancel(id: string, actor: ReservationActor) {
    return this.update(id, actor, { status: ReservationStatus.CANCELLED });
  }
}
