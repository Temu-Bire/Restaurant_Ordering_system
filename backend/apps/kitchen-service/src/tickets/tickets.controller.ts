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
import { Roles } from '@app/common/auth/roles.decorator.js';
import { Role } from '@app/contracts/roles.js';
import { CreateTicketDto, UpdateTicketDto, UpdateTicketItemDto } from './dto/ticket.dto.js';
import { TicketsService, TicketResponse, TicketItemResponse } from './tickets.service.js';

@ApiTags('tickets')
@ApiBearerAuth()
@Controller('tickets')
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Roles(Role.CHEF, Role.ADMIN)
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
  ): Promise<{ data: TicketResponse[]; meta: any }> {
    return this.tickets.findAll(page, limit, status as any, tableId);
  }

  @Roles(Role.CHEF, Role.ADMIN)
  @Get('order/:orderId')
  async findByOrder(
    @Param('orderId') orderId: string,
  ): Promise<TicketResponse | null> {
    return this.tickets.findByOrderId(orderId);
  }

  @Roles(Role.CHEF, Role.ADMIN)
  @Get('station/:stationId')
  async findByStation(
    @Param('stationId') stationId: string,
    @Query('status') status?: string,
  ): Promise<TicketItemResponse[]> {
    return this.tickets.findByStation(stationId, status as any);
  }

  @Roles(Role.CHEF, Role.ADMIN)
  @Get(':id')
  async findById(@Param('id') id: string): Promise<TicketResponse | null> {
    return this.tickets.findById(id);
  }

  @Roles(Role.CHEF, Role.ADMIN)
  @Post()
  async create(@Body() dto: CreateTicketDto): Promise<TicketResponse> {
    return this.tickets.create(dto);
  }

  @Roles(Role.CHEF, Role.ADMIN)
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateTicketDto,
  ): Promise<TicketResponse> {
    return this.tickets.update(id, dto);
  }

  @Roles(Role.CHEF, Role.ADMIN)
  @Patch(':id/start')
  async start(@Param('id') id: string): Promise<TicketResponse> {
    return this.tickets.startTicket(id);
  }

  @Roles(Role.CHEF, Role.ADMIN)
  @Patch(':id/complete')
  async complete(@Param('id') id: string): Promise<TicketResponse> {
    return this.tickets.completeTicket(id);
  }

  @Roles(Role.CHEF, Role.ADMIN)
  @Patch(':id/serve')
  async serve(@Param('id') id: string): Promise<TicketResponse> {
    return this.tickets.serveTicket(id);
  }

  @Roles(Role.CHEF, Role.ADMIN)
  @Patch(':id/cancel')
  async cancel(@Param('id') id: string): Promise<TicketResponse> {
    return this.tickets.cancelTicket(id);
  }

  @Roles(Role.CHEF, Role.ADMIN)
  @Patch(':ticketId/items/:itemId')
  async updateItem(
    @Param('ticketId') ticketId: string,
    @Param('itemId') itemId: string,
    @Body() dto: UpdateTicketItemDto,
  ): Promise<TicketItemResponse> {
    return this.tickets.updateItem(ticketId, itemId, dto);
  }

  @Roles(Role.CHEF, Role.ADMIN)
  @Patch(':ticketId/items/:itemId/start')
  async startItem(
    @Param('ticketId') ticketId: string,
    @Param('itemId') itemId: string,
  ): Promise<TicketItemResponse> {
    return this.tickets.startItem(ticketId, itemId);
  }

  @Roles(Role.CHEF, Role.ADMIN)
  @Patch(':ticketId/items/:itemId/complete')
  async completeItem(
    @Param('ticketId') ticketId: string,
    @Param('itemId') itemId: string,
  ): Promise<TicketItemResponse> {
    return this.tickets.completeItem(ticketId, itemId);
  }

  @Roles(Role.CHEF, Role.ADMIN)
  @Patch(':ticketId/items/:itemId/cancel')
  async cancelItem(
    @Param('ticketId') ticketId: string,
    @Param('itemId') itemId: string,
  ): Promise<TicketItemResponse> {
    return this.tickets.cancelItem(ticketId, itemId);
  }
}
