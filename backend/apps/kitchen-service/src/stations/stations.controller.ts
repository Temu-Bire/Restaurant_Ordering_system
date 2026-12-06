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
import { Roles } from '@app/common/auth/roles.decorator.js';
import { Role } from '@app/contracts/roles.js';
import type { JwtPayload } from '@app/contracts/roles.js';
import { CreateStationDto, UpdateStationDto } from './dto/station.dto.js';
import { StationsService, StationResponse } from './stations.service.js';

@ApiTags('stations')
@ApiBearerAuth()
@Controller('stations')
export class StationsController {
  constructor(private readonly stations: StationsService) {}

  @Roles(Role.CHEF, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Get()
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  async findAll(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('isActive') isActive?: boolean,
    @CurrentUser() user?: JwtPayload,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<{ data: StationResponse[]; meta: any }> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.stations.findAll(branchId, page, limit, isActive);
  }

  @Roles(Role.CHEF, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Get('type/:type')
  async findByType(
    @Param('type') type: string,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<StationResponse[]> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.stations.findByType(branchId, type as any);
  }

  @Roles(Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Post()
  async create(
    @Body() dto: CreateStationDto,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<StationResponse> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.stations.create(branchId, dto);
  }

  @Roles(Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateStationDto,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<StationResponse> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.stations.update(id, branchId, dto);
  }

  @Roles(Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Delete(':id')
  async delete(
    @Param('id') id: string,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<void> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.stations.delete(id, branchId);
  }
}