import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  BadRequestException,
  Headers,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@app/common/auth/current-user.decorator.js';
import { Roles, BranchRole } from '@app/common/auth/roles.decorator.js';
import { Role } from '@app/contracts/roles.js';
import type { JwtPayload } from '@app/contracts/roles.js';
import {
  CreateShiftDto,
  UpdateShiftDto,
  ShiftQueryDto,
  CreateShiftAssignmentDto,
  UpdateShiftAssignmentDto,
  ShiftAssignmentQueryDto,
} from './dto/shift.dto.js';
import { ShiftsService, ShiftResponse, ShiftAssignmentResponse } from './shifts.service.js';

@ApiTags('shifts')
@ApiBearerAuth()
@Controller('shifts')
export class ShiftsController {
  constructor(private readonly shifts: ShiftsService) {}

  // Shift CRUD
  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Get()
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'branchId', required: false, type: String })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  async findAllShifts(
    @Query() query: ShiftQueryDto,
    @CurrentUser() user: JwtPayload,
    @Headers('x-branch-id') headerBranchId?: string,
  ): Promise<{ data: ShiftResponse[]; meta: any }> {
    const effectiveBranchId = user.globalRole === Role.BRANCH_MANAGER ? (headerBranchId || query.branchId) : query.branchId;
    return this.shifts.findAllShifts({ ...query, branchId: effectiveBranchId });
  }

  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Get('templates/:id')
  async findShiftById(
    @Param('id') id: string,
  ): Promise<ShiftResponse | null> {
    return this.shifts.findShiftById(id);
  }

  @Roles(Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Post()
  async createShift(
    @Body() dto: CreateShiftDto,
  ): Promise<ShiftResponse> {
    return this.shifts.createShift(dto);
  }

  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Patch('templates/:id')
  async updateShift(
    @Param('id') id: string,
    @Body() dto: UpdateShiftDto,
  ): Promise<ShiftResponse> {
    return this.shifts.updateShift(id, dto);
  }

  @Roles(Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Delete('templates/:id')
  async deleteShift(
    @Param('id') id: string,
  ): Promise<void> {
    return this.shifts.deleteShift(id);
  }

  // Shift Assignment CRUD
  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Get('assignments')
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'employeeId', required: false, type: String })
  @ApiQuery({ name: 'shiftId', required: false, type: String })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, enum: ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] })
  @ApiQuery({ name: 'branchId', required: false, type: String })
  async findAllAssignments(
    @Query() query: ShiftAssignmentQueryDto,
    @CurrentUser() user: JwtPayload,
    @Headers('x-branch-id') headerBranchId?: string,
  ): Promise<{ data: ShiftAssignmentResponse[]; meta: any }> {
    const effectiveBranchId = user.globalRole === Role.BRANCH_MANAGER ? (headerBranchId || query.branchId) : query.branchId;
    return this.shifts.findAllAssignments({ ...query, branchId: effectiveBranchId });
  }

  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Get('assignments/:id')
  async findAssignmentById(
    @Param('id') id: string,
  ): Promise<ShiftAssignmentResponse | null> {
    return this.shifts.findAssignmentById(id);
  }

  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Post('assignments')
  async createAssignment(
    @Body() dto: CreateShiftAssignmentDto,
  ): Promise<ShiftAssignmentResponse> {
    return this.shifts.createAssignment(dto);
  }

  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Patch('assignments/:id')
  async updateAssignment(
    @Param('id') id: string,
    @Body() dto: UpdateShiftAssignmentDto,
  ): Promise<ShiftAssignmentResponse> {
    return this.shifts.updateAssignment(id, dto);
  }

  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Delete('assignments/:id')
  async deleteAssignment(
    @Param('id') id: string,
  ): Promise<void> {
    return this.shifts.deleteAssignment(id);
  }

  // Schedule views
  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Get('schedule/daily')
  @ApiQuery({ name: 'date', required: true, type: String, example: '2024-01-15' })
  @ApiQuery({ name: 'branchId', required: false, type: String })
  async getDailySchedule(
    @Query('date') date: string,
    @CurrentUser() user: JwtPayload,
    @Headers('x-branch-id') headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
  ): Promise<ShiftAssignmentResponse[]> {
    if (!date) {
      throw new BadRequestException('Date query parameter is required');
    }
    const effectiveBranchId = user.globalRole === Role.BRANCH_MANAGER ? (headerBranchId || queryBranchId) : queryBranchId;
    if (!effectiveBranchId) {
      throw new BadRequestException('Branch ID is required');
    }
    return this.shifts.getDailySchedule(effectiveBranchId, date);
  }

  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Get('schedule/weekly')
  @ApiQuery({ name: 'startDate', required: true, type: String, example: '2024-01-15' })
  @ApiQuery({ name: 'branchId', required: false, type: String })
  async getWeeklySchedule(
    @Query('startDate') startDate: string,
    @CurrentUser() user: JwtPayload,
    @Headers('x-branch-id') headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
  ): Promise<ShiftAssignmentResponse[]> {
    if (!startDate) {
      throw new BadRequestException('Start date query parameter is required');
    }
    const effectiveBranchId = user.globalRole === Role.BRANCH_MANAGER ? (headerBranchId || queryBranchId) : queryBranchId;
    if (!effectiveBranchId) {
      throw new BadRequestException('Branch ID is required');
    }
    return this.shifts.getWeeklySchedule(effectiveBranchId, startDate);
  }

  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Get('schedule/monthly')
  @ApiQuery({ name: 'year', required: true, type: Number, example: 2024 })
  @ApiQuery({ name: 'month', required: true, type: Number, example: 1 })
  @ApiQuery({ name: 'branchId', required: false, type: String })
  async getMonthlySchedule(
    @Query('year') year: number,
    @Query('month') month: number,
    @CurrentUser() user: JwtPayload,
    @Headers('x-branch-id') headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
  ): Promise<ShiftAssignmentResponse[]> {
    if (!year || !month) {
      throw new BadRequestException('Year and month query parameters are required');
    }
    const effectiveBranchId = user.globalRole === Role.BRANCH_MANAGER ? (headerBranchId || queryBranchId) : queryBranchId;
    if (!effectiveBranchId) {
      throw new BadRequestException('Branch ID is required');
    }
    return this.shifts.getMonthlySchedule(effectiveBranchId, year, month);
  }

  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN, Role.CASHIER, Role.WAITER, Role.CHEF, Role.INVENTORY_CLERK)
  @Get('schedule/employee/:employeeId')
  @ApiQuery({ name: 'startDate', required: true, type: String, example: '2024-01-15' })
  @ApiQuery({ name: 'endDate', required: true, type: String, example: '2024-01-31' })
  async getEmployeeSchedule(
    @Param('employeeId') employeeId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ShiftAssignmentResponse[]> {
    if (!startDate || !endDate) {
      throw new BadRequestException('Start date and end date query parameters are required');
    }

    // Employees can only view their own schedule unless they are managers
    const isManager = [Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN].includes(user.globalRole);
    if (!isManager) {
      const employee = await this.shifts.findAssignmentById(employeeId).then(() => null); // We need to check via employee service
      // For now, allow if they have access to the employee record
      // This would need a proper employee lookup
    }

    return this.shifts.getEmployeeSchedule(employeeId, startDate, endDate);
  }
}