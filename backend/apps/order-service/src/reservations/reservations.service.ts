import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ReservationStatus } from '@prisma/client';
import { EVENT_NAMES } from '@app/contracts/events.js';
import { Role } from '@app/contracts/roles.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  CreateReservationDto,
  UpdateReservationDto,
} from './dto/reservation.dto.js';

export interface ReservationActor {
  id: string;
  role: string;
  globalRole?: string;
  branchMemberships?: Array<{ branchId: string; role: string; isDefault?: boolean }>;
}

const toReservationResponse = (r: any, table?: { name: string; seats: number } | null) => ({
  id: r.id,
  branchId: r.branchId,
  tableId: r.tableId,
  tableName: table?.name,
  tableSeats: table?.seats,
  customerId: r.customerId,
  customerName: r.customerName,
  customerPhone: r.customerPhone ?? undefined,
  partySize: r.partySize,
  reservationAt: r.reservationAt.toISOString(),
  durationMinutes: r.durationMinutes,
  status: String(r.status).toLowerCase(),
  orderId: r.orderId ?? undefined,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});

@Injectable()
export class ReservationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: TransactionalOutbox,
  ) {}

  private isStaffOrAdmin(actor: ReservationActor): boolean {
    const role = actor.globalRole ?? actor.role;
    if (role !== Role.CUSTOMER) return true;
    return Boolean(
      actor.branchMemberships?.some((m) => m.role !== Role.CUSTOMER),
    );
  }

  async findAll(
    actor: ReservationActor,
    params: { branchId?: string; status?: string },
  ) {
    const where: any = {};
    if (!this.isStaffOrAdmin(actor)) {
      where.customerId = actor.id;
    } else if (params.branchId) {
      where.branchId = params.branchId;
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

    if (
      !this.isStaffOrAdmin(actor) &&
      reservation.customerId !== actor.id
    ) {
      throw new ForbiddenException('You can only view your own reservations');
    }

    const table = await this.prisma.restaurantTable.findUnique({
      where: { id: reservation.tableId },
      select: { name: true, seats: true },
    });

    return toReservationResponse(reservation, table);
  }

  async create(
    actor: ReservationActor,
    branchId: string,
    dto: CreateReservationDto,
  ) {
    if (!branchId) {
      throw new BadRequestException('branchId is required');
    }

    const table = await this.prisma.restaurantTable.findFirst({
      where: { id: dto.tableId, branchId },
    });
    if (!table) {
      throw new NotFoundException('Selected table was not found at this branch');
    }
    if (dto.partySize > table.seats) {
      throw new BadRequestException(
        `Party size (${dto.partySize}) exceeds table capacity (${table.seats} seats)`,
      );
    }

    const start = new Date(dto.reservationAt);
    if (Number.isNaN(start.getTime())) {
      throw new BadRequestException('Invalid reservationAt timestamp');
    }
    const durationMinutes = dto.durationMinutes ?? 60;
    const end = new Date(start.getTime() + durationMinutes * 60_000);

    const activeConflicts = await this.prisma.reservation.findMany({
      where: {
        tableId: table.id,
        status: { in: [ReservationStatus.PENDING, ReservationStatus.CONFIRMED] },
      },
    });

    const overlaps = activeConflicts.some((r) => {
      const rStart = r.reservationAt.getTime();
      const rEnd = rStart + r.durationMinutes * 60_000;
      return start.getTime() < rEnd && end.getTime() > rStart;
    });

    if (overlaps) {
      throw new ConflictException(
        'This table is already reserved during the selected time window',
      );
    }

    const reservation = await this.prisma.$transaction(async (tx) => {
      const created = await tx.reservation.create({
        data: {
          branchId,
          tableId: table.id,
          customerId: actor.id,
          customerName: dto.customerName || 'Guest',
          customerPhone: dto.customerPhone,
          partySize: dto.partySize,
          reservationAt: start,
          durationMinutes,
          status: ReservationStatus.PENDING,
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
            branchId: created.branchId,
          },
          occurredAt: new Date().toISOString(),
          correlationId: actor.id,
          branchId: created.branchId,
        },
        tx,
      );

      return created;
    });

    return toReservationResponse(reservation, {
      name: table.name,
      seats: table.seats,
    });
  }

  async update(
    id: string,
    actor: ReservationActor,
    dto: UpdateReservationDto,
  ) {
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

    const updated = await this.prisma.$transaction(async (tx) => {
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
              branchId: row.branchId,
              cancelledAt: new Date().toISOString(),
            },
            occurredAt: new Date().toISOString(),
            correlationId: actor.id,
            branchId: row.branchId,
          },
          tx,
        );
      }

      return row;
    });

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
