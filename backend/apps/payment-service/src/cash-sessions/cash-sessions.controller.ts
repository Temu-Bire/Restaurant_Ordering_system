import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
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

  @Roles(Role.WAITER, Role.ADMIN)
  @Get()
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, type: String })
  async findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
  ): Promise<{ data: CashSessionResponse[]; meta: any }> {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 20;
    return this.cashSessions.findAll(
      Number.isNaN(pageNum) ? 1 : Math.max(1, pageNum),
      Number.isNaN(limitNum) ? 20 : Math.min(100, Math.max(1, limitNum)),
      status,
    );
  }

  @Roles(Role.WAITER, Role.ADMIN)
  @Get('open')
  async getOpenSession(): Promise<CashSessionResponse | null> {
    return this.cashSessions.findOpenSession();
  }

  @Roles(Role.WAITER, Role.ADMIN)
  @Post()
  async open(
    @Body() dto: OpenCashSessionDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<CashSessionResponse> {
    return this.cashSessions.open(dto, user.sub);
  }

  @Roles(Role.WAITER, Role.ADMIN)
  @Patch(':id/close')
  async close(
    @Param('id') id: string,
    @Body() dto: CloseCashSessionDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<CashSessionResponse> {
    return this.cashSessions.close(id, dto, user.sub);
  }
}
