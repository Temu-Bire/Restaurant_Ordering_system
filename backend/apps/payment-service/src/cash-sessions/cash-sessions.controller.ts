import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Headers,
  BadRequestException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@app/common/auth/current-user.decorator.js';
import { Roles } from '@app/common/auth/roles.decorator.js';
import { Role } from '@app/contracts/roles.js';
import type { JwtPayload } from '@app/contracts/roles.js';
import { OpenCashSessionDto, CloseCashSessionDto } from './dto/cash-session.dto.js';
import { CashSessionsService, CashSessionResponse } from './cash-sessions.service.js';

@ApiTags('cash-sessions')
@ApiBearerAuth()
@Controller('cash-sessions')
export class CashSessionsController {
  constructor(private readonly cashSessions: CashSessionsService) {}

  @Roles(Role.CASHIER, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Get()
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'branchId', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  async findAll(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('branchId') branchId?: string,
    @Query('status') status?: string,
  ): Promise<{ data: CashSessionResponse[]; meta: any }> {
    return this.cashSessions.findAll(page, limit, branchId, status);
  }

  @Roles(Role.CASHIER, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Get('branch/:branchId/open')
  async getOpenSession(
    @Param('branchId') branchId: string,
  ): Promise<CashSessionResponse | null> {
    return this.cashSessions.findByBranch(branchId);
  }

  @Roles(Role.CASHIER, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Post()
  async open(
    @Body() dto: OpenCashSessionDto,
    @CurrentUser() user: JwtPayload,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<CashSessionResponse> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.cashSessions.open(dto, user.sub, branchId);
  }

  @Roles(Role.CASHIER, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Patch(':id/close')
  async close(
    @Param('id') id: string,
    @Body() dto: CloseCashSessionDto,
    @CurrentUser() user: JwtPayload,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<CashSessionResponse> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.cashSessions.close(id, dto, user.sub, branchId);
  }
}