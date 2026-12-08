import {
  BadRequestException,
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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { JwtPayload } from '@app/contracts/roles.js';
import { Role } from '@app/contracts/roles.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Public } from '../auth/public.decorator.js';
import {
  CurrentBranch,
  CurrentUser,
  Roles,
} from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import {
  CreateTableDto,
  UpdateTableDto,
  UpdateTableStatusDto,
} from './dto/table.dto.js';
import { TablesService } from './tables.service.js';

function resolveBranchId(
  headerBranchId?: string,
  queryBranchId?: string,
  user?: JwtPayload,
): string | undefined {
  return (
    headerBranchId ||
    queryBranchId ||
    user?.branchMemberships?.find((m) => m.isDefault)?.branchId ||
    user?.branchMemberships?.[0]?.branchId
  );
}

@ApiTags('tables')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('tables')
export class TablesController {
  constructor(private readonly tables: TablesService) {}

  @Public()
  @Get()
  findAll(
    @CurrentBranch() headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
  ) {
    return this.tables.findAll(headerBranchId || queryBranchId);
  }

  @ApiBearerAuth()
  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Post()
  create(
    @Body() dto: CreateTableDto,
    @CurrentUser() user: JwtPayload,
    @CurrentBranch() headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
  ) {
    const branchId = resolveBranchId(headerBranchId, queryBranchId, user);
    if (!branchId) {
      throw new BadRequestException('branchId is required');
    }
    return this.tables.create(branchId, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTableDto,
    @CurrentUser() user: JwtPayload,
    @CurrentBranch() headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
  ) {
    return this.tables.update(
      id,
      dto,
      resolveBranchId(headerBranchId, queryBranchId, user),
    );
  }

  @ApiBearerAuth()
  @Roles(
    Role.WAITER,
    Role.CASHIER,
    Role.BRANCH_MANAGER,
    Role.HQ_MANAGER,
    Role.SUPER_ADMIN,
  )
  @Patch(':id/status')
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTableStatusDto,
    @CurrentUser() user: JwtPayload,
    @CurrentBranch() headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
  ) {
    return this.tables.updateStatus(
      id,
      dto,
      user.sub,
      resolveBranchId(headerBranchId, queryBranchId, user),
    );
  }

  @ApiBearerAuth()
  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
    @CurrentBranch() headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
  ) {
    return this.tables.remove(
      id,
      resolveBranchId(headerBranchId, queryBranchId, user),
    );
  }
}
