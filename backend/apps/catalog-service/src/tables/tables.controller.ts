import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { JwtPayload } from '@app/contracts/roles.js';
import { Role } from '@app/contracts/roles.js';
import { Public } from '@app/common/auth/public.decorator.js';
import { Roles } from '@app/common/auth/roles.decorator.js';
import { CurrentUser } from '@app/common/auth/current-user.decorator.js';
import {
  CreateTableDto,
  UpdateTableDto,
  UpdateTableStatusDto,
  TableOccupancyDto,
} from './dto/table.dto.js';
import { AvailableTablesQueryDto } from './dto/available-tables-query.dto.js';
import { TablesService } from './tables.service.js';

@ApiTags('tables')
@Controller('tables')
export class TablesController {
  constructor(private readonly tables: TablesService) {}

  @Public()
  @Get()
  findAll() {
    return this.tables.findAll();
  }

  @Public()
  @Get('available')
  findAvailable(@Query() query: AvailableTablesQueryDto) {
    return this.tables.findAvailable(
      query.partySize,
      query.at,
      query.durationMinutes,
    );
  }

  @Public()
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.tables.findOne(id);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Post()
  create(@Body() dto: CreateTableDto) {
    return this.tables.create(dto);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTableDto) {
    return this.tables.update(id, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.WAITER, Role.ADMIN)
  @Patch(':id/status')
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTableStatusDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.tables.updateStatus(id, dto, user.sub);
  }

  @ApiBearerAuth()
  @Roles(Role.WAITER, Role.ADMIN)
  @Patch(':id/occupancy')
  setOccupancy(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TableOccupancyDto,
  ) {
    return this.tables.setOccupancy(id, dto.orderId, dto.occupied);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.tables.remove(id);
  }
}
