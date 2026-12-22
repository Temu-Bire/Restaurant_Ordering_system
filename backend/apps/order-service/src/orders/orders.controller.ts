import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { JwtPayload } from '@app/contracts/roles.js';
import { Role } from '@app/contracts/roles.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import {
  CorrelationId,
  CurrentUser,
  Roles,
} from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { AssignTableDto } from './dto/assign-table.dto.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { HandoverOrderDto } from './dto/handover-order.dto.js';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto.js';
import { OrderCheckoutService } from './order-checkout.service.js';
import { OrderLifecycleService } from './order-lifecycle.service.js';
import { OrderQueryService, type Actor } from './order-query.service.js';

function toActor(user: JwtPayload): Actor {
  return {
    id: user.sub,
    role: user.globalRole ?? Role.CUSTOMER,
    globalRole: user.globalRole,
  };
}

@ApiTags('orders')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('orders')
export class OrdersController {
  constructor(
    private readonly checkout: OrderCheckoutService,
    private readonly lifecycle: OrderLifecycleService,
    private readonly queries: OrderQueryService,
  ) {}

  @Roles(
    Role.WAITER,
    Role.CHEF,
    Role.ADMIN,
  )
  @Get()
  findAll(
    @CurrentUser() user: JwtPayload,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
  ) {
    return this.queries.findAll(toActor(user), {
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
      status,
    });
  }

  @Roles(Role.CUSTOMER)
  @Get('mine/completed-items')
  findMyCompletedItems(@CurrentUser() user: JwtPayload) {
    return this.queries.findMyCompletedItems(user.sub);
  }

  @Roles(Role.CUSTOMER)
  @Get('mine')
  findMine(@CurrentUser() user: JwtPayload) {
    return this.queries.findMine(user.sub);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.queries.findOne(id, toActor(user));
  }

  @Roles(Role.CUSTOMER, Role.WAITER)
  @Post()
  create(
    @Body() dto: CreateOrderDto,
    @CurrentUser() user: JwtPayload,
    @CorrelationId() correlationId: string,
    @Headers('authorization') authorization?: string,
  ) {
    const isCustomer = user.globalRole === Role.CUSTOMER;
    if (!isCustomer && String(dto.type).toUpperCase().replace(/-/g, '_') === 'DELIVERY') {
      throw new ForbiddenException('Waiters can only create dine-in and takeaway orders');
    }
    const customerId = isCustomer ? user.sub : (dto.customerId ?? null);

    return this.checkout.create({
      customerId,
      dto,
      correlationId: correlationId || user.sub,
      authorization,
      actorRole: user.globalRole ?? Role.CUSTOMER,
    });
  }

  @Roles(Role.WAITER)
  @Post('cleanup-holds')
  cleanupHolds() {
    return this.lifecycle.cleanupExpiredHolds();
  }

  @Roles(
    Role.WAITER,
    Role.CHEF,
  )
  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser() user: JwtPayload,
    @Headers('authorization') authorization?: string,
  ) {
    return this.lifecycle.updateStatus(id, dto, toActor(user), authorization);
  }

  @Roles(Role.WAITER)
  @Patch(':id/handover')
  handover(
    @Param('id') id: string,
    @Body() dto: HandoverOrderDto,
    @CurrentUser() user: JwtPayload,
    @Headers('authorization') authorization?: string,
  ) {
    return this.lifecycle.handover(id, toActor(user), dto, authorization);
  }

  @Roles(Role.WAITER)
  @Patch(':id/items/:itemId/serve')
  serveItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @CurrentUser() user: JwtPayload,
    @CorrelationId() correlationId: string,
  ) {
    return this.lifecycle.serveItem(id, itemId, toActor(user), correlationId || user.sub);
  }

  @Roles(Role.CUSTOMER, Role.WAITER)
  @Post(':id/cancel')
  cancel(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Headers('authorization') authorization?: string,
  ) {
    if (user.globalRole === Role.WAITER) {
      return this.lifecycle.cancelByStaff(id, toActor(user), authorization);
    }
    return this.lifecycle.cancel(id, user.sub, authorization);
  }

  @Roles(Role.WAITER)
  @Patch(':id/table')
  assignTable(
    @Param('id') id: string,
    @Body() dto: AssignTableDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.lifecycle.assignTable(id, dto.tableId, toActor(user), dto.tableLabel);
  }
}
