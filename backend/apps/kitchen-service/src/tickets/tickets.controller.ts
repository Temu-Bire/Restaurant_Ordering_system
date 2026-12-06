import {
  Body,
  Controller,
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
import { CreateTicketDto, UpdateTicketDto, UpdateTicketItemDto } from './dto/ticket.dto.js';
import { TicketsService, TicketResponse, TicketItemResponse } from './tickets.service.js';

@ApiTags('tickets')
@ApiBearerAuth()
@Controller('tickets')
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Roles(Role.CHEF, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Get()
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, enum: ['PENDING', 'IN_PROGRESS', 'READY', 'SERVED', 'CANCELLED'] })
  @ApiQuery({ name: 'tableId', required: false, type: String })
  async findAll(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('status') status?: string,
    @Query('tableId') tableId?: string,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<{ data: TicketResponse[]; meta: any }> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.tickets.findAll(branchId, page, limit, status as any, tableId);
  }

  @Roles(Role.CHEF, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Get('order/:orderId')
  async findByOrder(
    @Param('orderId') orderId: string,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<TicketResponse | null> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.tickets.findByOrderId(orderId, branchId);
  }

  @Roles(Role.CHEF, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Get('station/:stationId')
  async findByStation(
    @Param('stationId') stationId: string,
    @Query('status') status?: string,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<TicketItemResponse[]> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.tickets.findByStation(branchId, stationId, status as any);
  }

  @Roles(Role.CHEF, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Get(':id')
  async findById(
    @Param('id') id: string,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<TicketResponse | null> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.tickets.findById(id, branchId);
  }

  @Roles(Role.CHEF, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Post()
  async create(
    @Body() dto: CreateTicketDto,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<TicketResponse> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.tickets.create(branchId, dto);
  }

  @Roles(Role.CHEF, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateTicketDto,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<TicketResponse> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.tickets.update(id, branchId, dto);
  }

  @Roles(Role.CHEF, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Patch(':id/start')
  async start(
    @Param('id') id: string,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<TicketResponse> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.tickets.startTicket(id, branchId);
  }

  @Roles(Role.CHEF, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Patch(':id/complete')
  async complete(
    @Param('id') id: string,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<TicketResponse> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.tickets.completeTicket(id, branchId);
  }

  @Roles(Role.CHEF, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Patch(':id/serve')
  async serve(
    @Param('id') id: string,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<TicketResponse> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.tickets.serveTicket(id, branchId);
  }

  @Roles(Role.CHEF, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Patch(':id/cancel')
  async cancel(
    @Param('id') id: string,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<TicketResponse> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.tickets.cancelTicket(id, branchId);
  }

  @Roles(Role.CHEF, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Patch(':ticketId/items/:itemId')
  async updateItem(
    @Param('ticketId') ticketId: string,
    @Param('itemId') itemId: string,
    @Body() dto: UpdateTicketItemDto,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<TicketItemResponse> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.tickets.updateItem(ticketId, itemId, branchId, dto);
  }

  @Roles(Role.CHEF, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Patch(':ticketId/items/:itemId/start')
  async startItem(
    @Param('ticketId') ticketId: string,
    @Param('itemId') itemId: string,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<TicketItemResponse> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.tickets.startItem(ticketId, itemId, branchId);
  }

  @Roles(Role.CHEF, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Patch(':ticketId/items/:itemId/complete')
  async completeItem(
    @Param('ticketId') ticketId: string,
    @Param('itemId') itemId: string,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<TicketItemResponse> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.tickets.completeItem(ticketId, itemId, branchId);
  }

  @Roles(Role.CHEF, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Patch(':ticketId/items/:itemId/cancel')
  async cancelItem(
    @Param('ticketId') ticketId: string,
    @Param('itemId') itemId: string,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<TicketItemResponse> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.tickets.cancelItem(ticketId, itemId, branchId);
  }
}