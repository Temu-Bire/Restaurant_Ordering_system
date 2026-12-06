import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  BadRequestException,
  Headers,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@app/common/auth/current-user.decorator.js';
import { Roles } from '@app/common/auth/roles.decorator.js';
import { Role } from '@app/contracts/roles.js';
import type { JwtPayload } from '@app/contracts/roles.js';
import { ClockInDto, ClockOutDto, AttendanceQueryDto, TimeClockType, AttendanceStatus } from './dto/attendance.dto.js';
import { AttendanceService, TimeClockEntryResponse } from './attendance.service.js';

@ApiTags('attendance')
@ApiBearerAuth()
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Roles(Role.CASHIER, Role.WAITER, Role.CHEF, Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Post('clock-in')
  async clockIn(
    @Body() dto: ClockInDto,
    @CurrentUser() user: JwtPayload,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<TimeClockEntryResponse> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }

    // Find employee by userId
    const employee = await this.attendance.findEmployeeByUserId(user.sub);
    if (!employee) {
      throw new BadRequestException('No employee record found for current user');
    }

    if (employee.branchId !== branchId) {
      throw new BadRequestException('Employee does not belong to this branch');
    }

    return this.attendance.clockIn(employee.id, branchId, dto, user.sub);
  }

  @Roles(Role.CASHIER, Role.WAITER, Role.CHEF, Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Post('clock-out')
  async clockOut(
    @Body() dto: ClockOutDto,
    @CurrentUser() user: JwtPayload,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<TimeClockEntryResponse> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }

    // Find employee by userId
    const employee = await this.attendance.findEmployeeByUserId(user.sub);
    if (!employee) {
      throw new BadRequestException('No employee record found for current user');
    }

    if (employee.branchId !== branchId) {
      throw new BadRequestException('Employee does not belong to this branch');
    }

    return this.attendance.clockOut(employee.id, branchId, dto);
  }

  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Get()
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'employeeId', required: false, type: String })
  @ApiQuery({ name: 'branchId', required: false, type: String })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, enum: ['PRESENT', 'LATE', 'ABSENT', 'ON_LEAVE'] })
  @ApiQuery({ name: 'type', required: false, enum: ['CLOCK_IN', 'CLOCK_OUT'] })
  async findAll(
    @Query() query: AttendanceQueryDto,
    @CurrentUser() user: JwtPayload,
    @Headers('x-branch-id') headerBranchId?: string,
  ): Promise<{ data: TimeClockEntryResponse[]; meta: any }> {
    const effectiveBranchId = user.globalRole === Role.BRANCH_MANAGER ? (headerBranchId || query.branchId) : query.branchId;
    return this.attendance.findAll({ ...query, branchId: effectiveBranchId });
  }

  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Get('open')
  async getOpenClockIns(
    @Headers('x-branch-id') branchId?: string,
  ): Promise<TimeClockEntryResponse[]> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.attendance.getOpenClockIns(branchId);
  }

  @Roles(Role.CASHIER, Role.WAITER, Role.CHEF, Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Get('status')
  @ApiQuery({ name: 'date', required: false, type: String })
  async getMyStatus(
    @CurrentUser() user: JwtPayload,
    @Query('date') date?: string,
  ): Promise<{
    status: AttendanceStatus;
    clockIn?: TimeClockEntryResponse;
    clockOut?: TimeClockEntryResponse;
    shiftId?: string;
    shiftName?: string;
  }> {
    const employee = await this.attendance.findEmployeeByUserId(user.sub);
    if (!employee) {
      throw new BadRequestException('No employee record found for current user');
    }

    const targetDate = date || new Date().toISOString().split('T')[0];
    return this.attendance.getAttendanceStatus(employee.id, targetDate);
  }

  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Get('employee/:employeeId')
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  async findByEmployee(
    @Param('employeeId') employeeId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<TimeClockEntryResponse[]> {
    return this.attendance.findByEmployeeId(employeeId, startDate, endDate);
  }

  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Get('branch/:branchId')
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  async findByBranch(
    @Param('branchId') branchId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<TimeClockEntryResponse[]> {
    return this.attendance.findByBranchId(branchId, startDate, endDate);
  }

  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Get(':id')
  async findById(
    @Param('id') id: string,
  ): Promise<TimeClockEntryResponse | null> {
    return this.attendance.findById(id);
  }
}