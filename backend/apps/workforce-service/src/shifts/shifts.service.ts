import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client-workforce';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  CreateShiftDto,
  UpdateShiftDto,
  ShiftQueryDto,
  CreateShiftAssignmentDto,
  UpdateShiftAssignmentDto,
  ShiftAssignmentQueryDto,
} from './dto/shift.dto.js';

export interface ShiftResponse {
  id: string;
  branchId: string;
  name: string;
  startTime: string;
  endTime: string;
  isOvernight: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ShiftAssignmentResponse {
  id: string;
  employeeId: string;
  shiftId: string;
  date: string;
  status: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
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
export class ShiftsService {
  constructor(private readonly prisma: PrismaService) {}

  private toShiftResponse(shift: any): ShiftResponse {
    return {
      id: shift.id,
      branchId: shift.branchId,
      name: shift.name,
      startTime: shift.startTime.toISOString(),
      endTime: shift.endTime.toISOString(),
      isOvernight: shift.isOvernight,
      isActive: shift.isActive,
      createdAt: shift.createdAt.toISOString(),
      updatedAt: shift.updatedAt.toISOString(),
    };
  }

  private toAssignmentResponse(assignment: any): ShiftAssignmentResponse {
    return {
      id: assignment.id,
      employeeId: assignment.employeeId,
      shiftId: assignment.shiftId,
      date: assignment.date.toISOString().split('T')[0],
      status: assignment.status,
      notes: assignment.notes,
      createdAt: assignment.createdAt.toISOString(),
      updatedAt: assignment.updatedAt.toISOString(),
      employee: assignment.employee
        ? {
            id: assignment.employee.id,
            employeeCode: assignment.employee.employeeCode,
            position: assignment.employee.position,
          }
        : undefined,
      shift: assignment.shift
        ? {
            id: assignment.shift.id,
            name: assignment.shift.name,
            startTime: assignment.shift.startTime.toISOString(),
            endTime: assignment.shift.endTime.toISOString(),
          }
        : undefined,
    };
  }

  // Shift CRUD
  async createShift(dto: CreateShiftDto): Promise<ShiftResponse> {
    // Validate times
    const startTime = new Date(dto.startTime);
    const endTime = new Date(dto.endTime);

    if (startTime >= endTime && !dto.isOvernight) {
      throw new BadRequestException('End time must be after start time for non-overnight shifts');
    }

    const shift = await this.prisma.shift.create({
      data: {
        branchId: dto.branchId,
        name: dto.name,
        startTime,
        endTime,
        isOvernight: dto.isOvernight ?? false,
        isActive: dto.isActive ?? true,
      },
    });

    return this.toShiftResponse(shift);
  }

  async findAllShifts(query: ShiftQueryDto): Promise<{ data: ShiftResponse[]; meta: any }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.ShiftWhereInput = {};

    if (query.branchId) where.branchId = query.branchId;
    if (query.isActive !== undefined) where.isActive = query.isActive;

    const [shifts, total] = await this.prisma.$transaction([
      this.prisma.shift.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.shift.count({ where }),
    ]);

    return {
      data: shifts.map(this.toShiftResponse),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findShiftById(id: string): Promise<ShiftResponse | null> {
    const shift = await this.prisma.shift.findUnique({ where: { id } });
    return shift ? this.toShiftResponse(shift) : null;
  }

  async updateShift(id: string, dto: UpdateShiftDto): Promise<ShiftResponse> {
    const shift = await this.prisma.shift.findUnique({ where: { id } });
    if (!shift) {
      throw new NotFoundException('Shift not found');
    }

    const startTime = dto.startTime ? new Date(dto.startTime) : shift.startTime;
    const endTime = dto.endTime ? new Date(dto.endTime) : shift.endTime;
    const isOvernight = dto.isOvernight ?? shift.isOvernight;

    if (startTime >= endTime && !isOvernight) {
      throw new BadRequestException('End time must be after start time for non-overnight shifts');
    }

    const updated = await this.prisma.shift.update({
      where: { id },
      data: {
        name: dto.name,
        startTime,
        endTime,
        isOvernight,
        isActive: dto.isActive,
      },
    });

    return this.toShiftResponse(updated);
  }

  async deleteShift(id: string): Promise<void> {
    const shift = await this.prisma.shift.findUnique({
      where: { id },
      include: { assignments: true },
    });
    if (!shift) {
      throw new NotFoundException('Shift not found');
    }

    if (shift.assignments.length > 0) {
      throw new BadRequestException('Cannot delete shift with existing assignments');
    }

    await this.prisma.shift.delete({ where: { id } });
  }

  // Shift Assignment CRUD
  async createAssignment(dto: CreateShiftAssignmentDto): Promise<ShiftAssignmentResponse> {
    // Verify employee exists
    const employee = await this.prisma.employee.findUnique({ where: { id: dto.employeeId } });
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    // Verify shift exists
    const shift = await this.prisma.shift.findUnique({ where: { id: dto.shiftId } });
    if (!shift) {
      throw new NotFoundException('Shift not found');
    }

    // Check for overlapping assignments on the same date
    const date = new Date(dto.date);
    date.setHours(0, 0, 0, 0);

    const existing = await this.prisma.shiftAssignment.findFirst({
      where: {
        employeeId: dto.employeeId,
        date,
      },
      include: { shift: true },
    });

    if (existing) {
      // Check time overlap
      const newShiftStart = shift.startTime;
      const newShiftEnd = shift.endTime;
      const existingShiftStart = existing.shift.startTime;
      const existingShiftEnd = existing.shift.endTime;

      // Convert to minutes for comparison
      const newStartMins = newShiftStart.getHours() * 60 + newShiftStart.getMinutes();
      const newEndMins = newShiftEnd.getHours() * 60 + newShiftEnd.getMinutes();
      const existingStartMins = existingShiftStart.getHours() * 60 + existingShiftStart.getMinutes();
      const existingEndMins = existingShiftEnd.getHours() * 60 + existingShiftEnd.getMinutes();

      // Handle overnight shifts
      const newIsOvernight = shift.isOvernight;
      const existingIsOvernight = existing.shift.isOvernight;

      let hasOverlap = false;

      if (newIsOvernight && existingIsOvernight) {
        // Both overnight - they overlap if they share any time
        hasOverlap = true;
      } else if (newIsOvernight) {
        // New is overnight, existing is not
        // Overnight spans midnight, so it overlaps with any shift that has time in its range
        hasOverlap = (newStartMins < existingEndMins) || (newEndMins > existingStartMins);
      } else if (existingIsOvernight) {
        // Existing is overnight, new is not
        hasOverlap = (existingStartMins < newEndMins) || (existingEndMins > newStartMins);
      } else {
        // Neither is overnight - standard overlap check
        hasOverlap = newStartMins < existingEndMins && newEndMins > existingStartMins;
      }

      if (hasOverlap) {
        throw new BadRequestException('Employee already has an overlapping shift on this date');
      }
    }

    const assignment = await this.prisma.shiftAssignment.create({
      data: {
        employeeId: dto.employeeId,
        shiftId: dto.shiftId,
        date,
        status: 'SCHEDULED',
        notes: dto.notes,
      },
      include: { employee: true, shift: true },
    });

    return this.toAssignmentResponse(assignment);
  }

  async findAllAssignments(query: ShiftAssignmentQueryDto): Promise<{ data: ShiftAssignmentResponse[]; meta: any }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.ShiftAssignmentWhereInput = {};

    if (query.employeeId) where.employeeId = query.employeeId;
    if (query.shiftId) where.shiftId = query.shiftId;
    if (query.status) where.status = query.status;
    if (query.startDate || query.endDate) {
      where.date = {};
      if (query.startDate) where.date.gte = new Date(query.startDate);
      if (query.endDate) where.date.lte = new Date(query.endDate);
    }
    if (query.branchId) {
      // Join through employee to filter by branch
      where.employee = { branchId: query.branchId };
    }

    const [assignments, total] = await this.prisma.$transaction([
      this.prisma.shiftAssignment.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ date: 'asc' }, { shift: { startTime: 'asc' } }],
        include: { employee: true, shift: true },
      }),
      this.prisma.shiftAssignment.count({ where }),
    ]);

    return {
      data: assignments.map(this.toAssignmentResponse),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findAssignmentById(id: string): Promise<ShiftAssignmentResponse | null> {
    const assignment = await this.prisma.shiftAssignment.findUnique({
      where: { id },
      include: { employee: true, shift: true },
    });
    return assignment ? this.toAssignmentResponse(assignment) : null;
  }

  async updateAssignment(id: string, dto: UpdateShiftAssignmentDto): Promise<ShiftAssignmentResponse> {
    const assignment = await this.prisma.shiftAssignment.findUnique({
      where: { id },
      include: { employee: true, shift: true },
    });
    if (!assignment) {
      throw new NotFoundException('Shift assignment not found');
    }

    const updated = await this.prisma.shiftAssignment.update({
      where: { id },
      data: {
        status: dto.status,
        notes: dto.notes,
      },
      include: { employee: true, shift: true },
    });

    return this.toAssignmentResponse(updated);
  }

  async deleteAssignment(id: string): Promise<void> {
    const assignment = await this.prisma.shiftAssignment.findUnique({ where: { id } });
    if (!assignment) {
      throw new NotFoundException('Shift assignment not found');
    }

    await this.prisma.shiftAssignment.delete({ where: { id } });
  }

  // Schedule views
  async getDailySchedule(branchId: string, date: string): Promise<ShiftAssignmentResponse[]> {
    const targetDate = new Date(date);
    targetDate.setHours(0, 0, 0, 0);

    const assignments = await this.prisma.shiftAssignment.findMany({
      where: {
        date: targetDate,
        employee: { branchId },
      },
      include: { employee: true, shift: true },
      orderBy: { shift: { startTime: 'asc' } },
    });

    return assignments.map(this.toAssignmentResponse);
  }

  async getWeeklySchedule(branchId: string, startDate: string): Promise<ShiftAssignmentResponse[]> {
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    end.setHours(23, 59, 59, 999);

    const assignments = await this.prisma.shiftAssignment.findMany({
      where: {
        date: { gte: start, lte: end },
        employee: { branchId },
      },
      include: { employee: true, shift: true },
      orderBy: [{ date: 'asc' }, { shift: { startTime: 'asc' } }],
    });

    return assignments.map(this.toAssignmentResponse);
  }

  async getMonthlySchedule(branchId: string, year: number, month: number): Promise<ShiftAssignmentResponse[]> {
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 0, 23, 59, 59, 999);

    const assignments = await this.prisma.shiftAssignment.findMany({
      where: {
        date: { gte: start, lte: end },
        employee: { branchId },
      },
      include: { employee: true, shift: true },
      orderBy: [{ date: 'asc' }, { shift: { startTime: 'asc' } }],
    });

    return assignments.map(this.toAssignmentResponse);
  }

  async getEmployeeSchedule(employeeId: string, startDate: string, endDate: string): Promise<ShiftAssignmentResponse[]> {
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);

    const assignments = await this.prisma.shiftAssignment.findMany({
      where: {
        employeeId,
        date: { gte: start, lte: end },
      },
      include: { employee: true, shift: true },
      orderBy: [{ date: 'asc' }, { shift: { startTime: 'asc' } }],
    });

    return assignments.map(this.toAssignmentResponse);
  }
}