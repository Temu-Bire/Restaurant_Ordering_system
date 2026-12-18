import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Roles } from '@app/common/auth/roles.decorator.js';
import { Role } from '@app/contracts/roles.js';
import { StationsService, StationResponse } from './stations.service.js';

@ApiTags('stations')
@ApiBearerAuth()
@Controller('stations')
export class StationsController {
  constructor(private readonly stations: StationsService) {}

  @Roles(Role.CHEF, Role.ADMIN)
  @Get()
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  async findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('isActive') isActive?: string,
  ): Promise<{ data: StationResponse[]; meta: any }> {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 20;
    return this.stations.findAll(
      Number.isNaN(pageNum) ? 1 : Math.max(1, pageNum),
      Number.isNaN(limitNum) ? 20 : Math.min(100, Math.max(1, limitNum)),
      isActive === 'true' ? true : isActive === 'false' ? false : undefined,
    );
  }

  @Roles(Role.CHEF, Role.ADMIN)
  @Get('type/:type')
  async findByType(@Param('type') type: string): Promise<StationResponse[]> {
    return this.stations.findByType(type as any);
  }

}
