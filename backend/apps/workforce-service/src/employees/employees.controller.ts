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
  NotFoundException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@app/common/auth/current-user.decorator.js';
import { Roles, BranchRole } from '@app/common/auth/roles.decorator.js';
import { Role } from '@app/contracts/roles.js';
import type { JwtPayload } from '@app/contracts/roles.js';
import { CreateEmployeeDto, UpdateEmployeeDto, EmployeeQueryDto } from './dto/employee.dto.js';
import { EmployeesService, EmployeeResponse } from './employees.service.js';

@ApiTags('employees')
@ApiBearerAuth()
@Controller('employees')
export class EmployeesController {
  constructor(private readonly employees: EmployeesService) {}

  @Roles(Role.ADMIN)
  @Get()
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'branchId', required: false, type: String })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  @ApiQuery({ name: 'search', required: false, type: String })
  async findAll(
    @Query() query: EmployeeQueryDto,
    @CurrentUser() user: JwtPayload,
    @Headers('x-branch-id') headerBranchId?: string,
  ): Promise<{ data: EmployeeResponse[]; meta: any }> {
    // Branch filtering: use header branchId if user is ADMIN
    const effectiveBranchId = user.globalRole === Role.ADMIN ? (headerBranchId || query.branchId) : query.branchId;
    return this.employees.findAll({ ...query, branchId: effectiveBranchId });
  }

  @Roles(Role.ADMIN)
  @Get(':id')
  async findById(
    @Param('id') id: string,
  ): Promise<EmployeeResponse | null> {
    return this.employees.findById(id);
  }

  @Roles(Role.ADMIN)
  @Get('user/:userId')
  async findByUserId(
    @Param('userId') userId: string,
  ): Promise<EmployeeResponse | null> {
    return this.employees.findByUserId(userId);
  }

  @Roles(Role.ADMIN)
  @Get('code/:employeeCode')
  async findByEmployeeCode(
    @Param('employeeCode') employeeCode: string,
  ): Promise<EmployeeResponse | null> {
    return this.employees.findByEmployeeCode(employeeCode);
  }

  @Roles(Role.ADMIN)
  @Post()
  async create(
    @Body() dto: CreateEmployeeDto,
  ): Promise<EmployeeResponse> {
    return this.employees.create(dto);
  }

  @Roles(Role.ADMIN)
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateEmployeeDto,
  ): Promise<EmployeeResponse> {
    return this.employees.update(id, dto);
  }

  @Roles(Role.ADMIN)
  @Patch(':id/deactivate')
  async deactivate(
    @Param('id') id: string,
  ): Promise<EmployeeResponse> {
    return this.employees.deactivate(id);
  }

  @Roles(Role.ADMIN)
  @Patch(':id/activate')
  async activate(
    @Param('id') id: string,
  ): Promise<EmployeeResponse> {
    return this.employees.activate(id);
  }

  @Roles(Role.ADMIN)
  @Delete(':id')
  async delete(
    @Param('id') id: string,
  ): Promise<void> {
    return this.employees.delete(id);
  }
}