import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, AttendanceStatus as PrismaAttendanceStatus, TimeClockType as PrismaTimeClockType } from '@prisma/client-workforce';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  ClockInDto,
  ClockOutDto,
  AttendanceQueryDto,
  TimeClockType,
  AttendanceStatus,
} from './dto/attendance.dto.js';

export interface TimeClockEntryResponse {
  id: string;
  employeeId: string;
  branchId: string;
  shiftId: string | null;
  type: TimeClockType;
  clockedAt: string;
  status: AttendanceStatus;
  notes: string | null;
  createdAt: string;
  employee?: {
    id: string;
    employeeCode: string;
    position: string;
  };
  shift?: {
    id: string;
    name: string;
    startTime: string;
    endTime: string;
  };
}

@Injectable()
export class AttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  private toResponse(entry: any): TimeClockEntryResponse {
    return {
      id: entry.id,
      employeeId: entry.employeeId,
      branchId: entry.branchId,
      shiftId: entry.shiftId,
      type: entry.type,
      clockedAt: entry.clockedAt.toISOString(),
      status: entry.status as AttendanceStatus,
      notes: entry.notes ?? null,
      createdAt: entry.createdAt.toISOString(),
      employee: entry.employee
        ? {
            id: entry.employee.id,
            employeeCode: entry.employee.employeeCode,
            position: entry.employee.position,
          }
        : undefined,
      shift: entry.shift
        ? {
            id: entry.shift.id,
            name: entry.shift.name,
            startTime: entry.shift.startTime.toISOString(),
            endTime: entry.shift.endTime.toISOString(),
          }
        : undefined,
    };
  }

  async clockIn(employeeId: string, branchId: string, dto: ClockInDto, userId: string): Promise<TimeClockEntryResponse> {
    // Verify employee exists and belongs to branch
    const employee = await this.prisma.employee.findFirst({
      where: { id: employeeId, branchId },
    });
    if (!employee) {
      throw new NotFoundException('Employee not found in this branch');
    }

    // Check for open clock-in (no matching clock-out)
    const openClockIn = await this.prisma.timeClockEntry.findFirst({
      where: {
        employeeId,
        type: TimeClockType.CLOCK_IN,
        // No corresponding clock-out after this clock-in
      },
      orderBy: { clockedAt: 'desc' },
    });

    // Check if there's a clock-out after the last clock-in
    if (openClockIn) {
      const clockOutAfter = await this.prisma.timeClockEntry.findFirst({
        where: {
          employeeId,
          type: TimeClockType.CLOCK_OUT,
          clockedAt: { gt: openClockIn.clockedAt },
        },
      });
      if (!clockOutAfter) {
        throw new BadRequestException('Employee already has an open clock-in. Must clock out first.');
      }
    }

    // Determine status based on shift if provided
    let status: AttendanceStatus = AttendanceStatus.PRESENT;
    let shiftId: string | null = dto.shiftId || null;

    if (dto.shiftId) {
      const shift = await this.prisma.shift.findUnique({ where: { id: dto.shiftId } });
      if (!shift) {
        throw new NotFoundException('Shift not found');
      }
      if (shift.branchId !== branchId) {
        throw new BadRequestException('Shift does not belong to this branch');
      }

      // Check if clock-in is late (more than 15 minutes after shift start)
      const now = new Date();
      const shiftStartToday = new Date(now);
      shiftStartToday.setHours(shift.startTime.getHours(), shift.startTime.getMinutes(), shift.startTime.getSeconds(), 0);
      
      // If clock-in is after shift start + 15 minutes, mark as LATE
      const lateThreshold = new Date(shiftStartToday.getTime() + 15 * 60 * 1000);
      if (now > lateThreshold) {
        status = AttendanceStatus.LATE;
      }
    }

    const entry = await this.prisma.timeClockEntry.create({
      data: {
        employeeId,
        branchId,
        shiftId,
        type: TimeClockType.CLOCK_IN,
        clockedAt: new Date(),
        status,
        notes: dto.notes,
      },
      include: { employee: true, shift: true },
    });

    return this.toResponse(entry);
  }

  async clockOut(employeeId: string, branchId: string, dto: ClockOutDto): Promise<TimeClockEntryResponse> {
    // Verify employee exists and belongs to branch
    const employee = await this.prisma.employee.findFirst({
      where: { id: employeeId, branchId },
    });
    if (!employee) {
      throw new NotFoundException('Employee not found in this branch');
    }

    // Find the most recent open clock-in
    const openClockIn = await this.prisma.timeClockEntry.findFirst({
      where: {
        employeeId,
        type: TimeClockType.CLOCK_IN,
      },
      orderBy: { clockedAt: 'desc' },
    });

    if (!openClockIn) {
      throw new BadRequestException('No open clock-in found. Must clock in first.');
    }

    // Check if there's already a clock-out after this clock-in
    const clockOutAfter = await this.prisma.timeClockEntry.findFirst({
      where: {
        employeeId,
        type: TimeClockType.CLOCK_OUT,
        clockedAt: { gt: openClockIn.clockedAt },
      },
    });

    if (clockOutAfter) {
      throw new BadRequestException('This clock-in already has a corresponding clock-out.');
    }

    // Determine status based on shift if linked
    let status: AttendanceStatus = AttendanceStatus.PRESENT;
    if (openClockIn.shiftId) {
      const shift = await this.prisma.shift.findUnique({ where: { id: openClockIn.shiftId } });
      if (shift) {
        const now = new Date();
        const shiftEndToday = new Date(now);
        shiftEndToday.setHours(shift.endTime.getHours(), shift.endTime.getMinutes(), shift.endTime.getSeconds(), 0);
        
        // If clock-out is before shift end - 15 minutes, could be early departure
        // For now, we'll keep it as PRESENT unless business rules specify otherwise
      }
    }

    const entry = await this.prisma.timeClockEntry.create({
      data: {
        employeeId,
        branchId,
        shiftId: openClockIn.shiftId,
        type: TimeClockType.CLOCK_OUT,
        clockedAt: new Date(),
        status,
        notes: dto.notes,
      },
      include: { employee: true, shift: true },
    });

    return this.toResponse(entry);
  }

  async findAll(query: AttendanceQueryDto): Promise<{ data: TimeClockEntryResponse[]; meta: any }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.TimeClockEntryWhereInput = {};

    if (query.employeeId) where.employeeId = query.employeeId;
    if (query.branchId) where.branchId = query.branchId;
    if (query.type) where.type = query.type;
    if (query.status) where.status = query.status;
    if (query.startDate || query.endDate) {
      where.clockedAt = {};
      if (query.startDate) where.clockedAt.gte = new Date(query.startDate);
      if (query.endDate) {
        const endDate = new Date(query.endDate);
        endDate.setHours(23, 59, 59, 999);
        where.clockedAt.lte = endDate;
      }
    }

    const [entries, total] = await this.prisma.$transaction([
      this.prisma.timeClockEntry.findMany({
        where,
        skip,
        take: limit,
        orderBy: { clockedAt: 'desc' },
        include: { employee: true, shift: true },
      }),
      this.prisma.timeClockEntry.count({ where }),
    ]);

    return {
      data: entries.map(this.toResponse),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string): Promise<TimeClockEntryResponse | null> {
    const entry = await this.prisma.timeClockEntry.findUnique({
      where: { id },
      include: { employee: true, shift: true },
    });
    return entry ? this.toResponse(entry) : null;
  }

  async findByEmployeeId(employeeId: string, startDate?: string, endDate?: string): Promise<TimeClockEntryResponse[]> {
    const where: Prisma.TimeClockEntryWhereInput = { employeeId };
    if (startDate || endDate) {
      where.clockedAt = {};
      if (startDate) where.clockedAt.gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        where.clockedAt.lte = end;
      }
    }

    const entries = await this.prisma.timeClockEntry.findMany({
      where,
      orderBy: { clockedAt: 'desc' },
      include: { employee: true, shift: true },
    });

    return entries.map(this.toResponse);
  }

  async findByBranchId(branchId: string, startDate?: string, endDate?: string): Promise<TimeClockEntryResponse[]> {
    const where: Prisma.TimeClockEntryWhereInput = { branchId };
    if (startDate || endDate) {
      where.clockedAt = {};
      if (startDate) where.clockedAt.gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        where.clockedAt.lte = end;
      }
    }

    const entries = await this.prisma.timeClockEntry.findMany({
      where,
      orderBy: { clockedAt: 'desc' },
      include: { employee: true, shift: true },
    });

    return entries.map(this.toResponse);
  }

  async getAttendanceStatus(employeeId: string, date: string): Promise<{
    status: AttendanceStatus;
    clockIn?: TimeClockEntryResponse;
    clockOut?: TimeClockEntryResponse;
    shiftId?: string;
    shiftName?: string;
  }> {
    const targetDate = new Date(date);
    targetDate.setHours(0, 0, 0, 0);
    const nextDate = new Date(targetDate);
    nextDate.setDate(nextDate.getDate() + 1);

    const entries = await this.prisma.timeClockEntry.findMany({
      where: {
        employeeId,
        clockedAt: { gte: targetDate, lt: nextDate },
      },
      orderBy: { clockedAt: 'asc' },
      include: { shift: true },
    });

    const clockIn = entries.find(e => e.type === PrismaTimeClockType.CLOCK_IN);
    const clockOut = entries.find(e => e.type === PrismaTimeClockType.CLOCK_OUT);

    let status: AttendanceStatus = AttendanceStatus.ABSENT;
    if (clockIn && clockOut) {
      status = clockIn.status as AttendanceStatus; // Use clock-in status
    } else if (clockIn && !clockOut) {
      status = AttendanceStatus.PRESENT; // Still clocked in
    }

    return {
      status,
      clockIn: clockIn ? this.toResponse(clockIn) : undefined,
      clockOut: clockOut ? this.toResponse(clockOut) : undefined,
      shiftId: clockIn?.shiftId,
      shiftName: clockIn?.shift?.name ?? undefined,
    } as {
      status: AttendanceStatus;
      clockIn?: TimeClockEntryResponse;
      clockOut?: TimeClockEntryResponse;
      shiftId?: string;
      shiftName?: string;
    };
  }

  async getOpenClockIns(branchId: string): Promise<TimeClockEntryResponse[]> {
    // Find all employees in branch
    const employees = await this.prisma.employee.findMany({
      where: { branchId },
      select: { id: true },
    });

    const employeeIds = employees.map(e => e.id);

    // Find clock-ins without matching clock-outs
    const clockIns = await this.prisma.timeClockEntry.findMany({
      where: {
        employeeId: { in: employeeIds },
        type: TimeClockType.CLOCK_IN,
      },
      orderBy: { clockedAt: 'desc' },
      include: { employee: true, shift: true },
    });

    // Filter out those that have a clock-out after them
    const result: TimeClockEntryResponse[] = [];
    for (const clockIn of clockIns) {
      const clockOutAfter = await this.prisma.timeClockEntry.findFirst({
        where: {
          employeeId: clockIn.employeeId,
          type: TimeClockType.CLOCK_OUT,
          clockedAt: { gt: clockIn.clockedAt },
        },
      });
      if (!clockOutAfter) {
        result.push(this.toResponse(clockIn));
      }
    }

    return result;
  }

  async findEmployeeByUserId(userId: string): Promise<{ id: string; branchId: string } | null> {
    const employee = await this.prisma.employee.findUnique({
      where: { userId },
      select: { id: true, branchId: true },
    });
    return employee;
  }
}