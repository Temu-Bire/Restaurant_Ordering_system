import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client-workforce';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateEmployeeDto, UpdateEmployeeDto, EmployeeQueryDto } from './dto/employee.dto.js';

export interface EmployeeResponse {
  id: string;
  userId: string;
  employeeCode: string;
  branchId: string;
  position: string;
  hireDate: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

@Injectable()
export class EmployeesService {
  constructor(private readonly prisma: PrismaService) {}

  private toResponse(employee: any): EmployeeResponse {
    return {
      id: employee.id,
      userId: employee.userId,
      employeeCode: employee.employeeCode,
      branchId: employee.branchId,
      position: employee.position,
      hireDate: employee.hireDate.toISOString(),
      isActive: employee.isActive,
      createdAt: employee.createdAt.toISOString(),
      updatedAt: employee.updatedAt.toISOString(),
    };
  }

  async create(dto: CreateEmployeeDto): Promise<EmployeeResponse> {
    // Check if userId already has an employee record
    const existingByUserId = await this.prisma.employee.findUnique({
      where: { userId: dto.userId },
    });
    if (existingByUserId) {
      throw new BadRequestException('User already has an employee record');
    }

    // Check if employeeCode is unique
    const existingByCode = await this.prisma.employee.findUnique({
      where: { employeeCode: dto.employeeCode },
    });
    if (existingByCode) {
      throw new BadRequestException('Employee code already exists');
    }

    const employee = await this.prisma.employee.create({
      data: {
        userId: dto.userId,
        employeeCode: dto.employeeCode,
        branchId: dto.branchId,
        position: dto.position,
        hireDate: new Date(dto.hireDate),
        isActive: dto.isActive ?? true,
      },
    });

    return this.toResponse(employee);
  }

  async findAll(query: EmployeeQueryDto): Promise<{ data: EmployeeResponse[]; meta: any }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.EmployeeWhereInput = {};

    if (query.branchId) where.branchId = query.branchId;
    if (query.isActive !== undefined) where.isActive = query.isActive;
    if (query.search) {
      where.OR = [
        { employeeCode: { contains: query.search, mode: 'insensitive' } },
        { position: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [employees, total] = await this.prisma.$transaction([
      this.prisma.employee.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.employee.count({ where }),
    ]);

    return {
      data: employees.map(this.toResponse),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string): Promise<EmployeeResponse | null> {
    const employee = await this.prisma.employee.findUnique({ where: { id } });
    return employee ? this.toResponse(employee) : null;
  }

  async findByUserId(userId: string): Promise<EmployeeResponse | null> {
    const employee = await this.prisma.employee.findUnique({ where: { userId } });
    return employee ? this.toResponse(employee) : null;
  }

  async findByEmployeeCode(employeeCode: string): Promise<EmployeeResponse | null> {
    const employee = await this.prisma.employee.findUnique({ where: { employeeCode } });
    return employee ? this.toResponse(employee) : null;
  }

  async update(id: string, dto: UpdateEmployeeDto): Promise<EmployeeResponse> {
    const employee = await this.prisma.employee.findUnique({ where: { id } });
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    // Check employeeCode uniqueness if being changed
    if (dto.employeeCode && dto.employeeCode !== employee.employeeCode) {
      const existing = await this.prisma.employee.findUnique({
        where: { employeeCode: dto.employeeCode },
      });
      if (existing) {
        throw new BadRequestException('Employee code already exists');
      }
    }

    const updated = await this.prisma.employee.update({
      where: { id },
      data: {
        employeeCode: dto.employeeCode,
        branchId: dto.branchId,
        position: dto.position,
        hireDate: dto.hireDate ? new Date(dto.hireDate) : undefined,
        isActive: dto.isActive,
      },
    });

    return this.toResponse(updated);
  }

  async deactivate(id: string): Promise<EmployeeResponse> {
    const employee = await this.prisma.employee.findUnique({ where: { id } });
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    const updated = await this.prisma.employee.update({
      where: { id },
      data: { isActive: false },
    });

    return this.toResponse(updated);
  }

  async activate(id: string): Promise<EmployeeResponse> {
    const employee = await this.prisma.employee.findUnique({ where: { id } });
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    const updated = await this.prisma.employee.update({
      where: { id },
      data: { isActive: true },
    });

    return this.toResponse(updated);
  }

  async delete(id: string): Promise<void> {
    const employee = await this.prisma.employee.findUnique({ where: { id } });
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    // Check for related records
    const [shiftCount, attendanceCount] = await this.prisma.$transaction([
      this.prisma.shiftAssignment.count({ where: { employeeId: id } }),
      this.prisma.timeClockEntry.count({ where: { employeeId: id } }),
    ]);

    if (shiftCount > 0 || attendanceCount > 0) {
      throw new BadRequestException('Cannot delete employee with existing shifts or attendance records');
    }

    await this.prisma.employee.delete({ where: { id } });
  }
}