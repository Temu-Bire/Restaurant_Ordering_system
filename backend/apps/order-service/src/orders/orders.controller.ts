import {
  BadRequestException,
  Body,
  Controller,
  Get,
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
  CurrentBranch,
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
    role: user.globalRole ?? user.branchMemberships?.[0]?.role ?? Role.CUSTOMER,
    globalRole: user.globalRole,
    branchMemberships: user.branchMemberships,
  };
}

function resolveBranchId(
  headerBranchId?: string,
  bodyOrQueryBranchId?: string,
  user?: JwtPayload,
): string | undefined {
  return (
    headerBranchId ||
    bodyOrQueryBranchId ||
    user?.branchMemberships?.find((m) => m.isDefault)?.branchId ||
    user?.branchMemberships?.[0]?.branchId
  );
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
    Role.CASHIER,
    Role.WAITER,
    Role.CHEF,
    Role.BRANCH_MANAGER,
    Role.HQ_MANAGER,
    Role.SUPER_ADMIN,
  )
  @Get()
  findAll(
    @CurrentUser() user: JwtPayload,
    @CurrentBranch() headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
  ) {
    return this.queries.findAll(toActor(user), {
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
      status,
      branchId: headerBranchId || queryBranchId,
    });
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

  @Roles(Role.CUSTOMER)
  @Post()
  create(
    @Body() dto: CreateOrderDto,
    @CurrentUser() user: JwtPayload,
    @CorrelationId() correlationId: string,
    @CurrentBranch() headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
  ) {
    const branchId = resolveBranchId(
      headerBranchId,
      dto.branchId ?? queryBranchId,
      user,
    );
    if (!branchId) {
      throw new BadRequestException('branchId is required');
    }

    return this.checkout.create({
      customerId: user.sub,
      dto,
      branchId,
      correlationId: correlationId || user.sub,
    });
  }

  @Roles(
    Role.CASHIER,
    Role.WAITER,
    Role.CHEF,
    Role.BRANCH_MANAGER,
    Role.HQ_MANAGER,
    Role.SUPER_ADMIN,
  )
  @Post('cleanup-holds')
  cleanupHolds(
    @CurrentUser() user: JwtPayload,
    @CurrentBranch() headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
  ) {
    return this.lifecycle.cleanupExpiredHolds(
      resolveBranchId(headerBranchId, queryBranchId, user),
    );
  }

  @Roles(
    Role.CASHIER,
    Role.WAITER,
    Role.CHEF,
    Role.BRANCH_MANAGER,
    Role.HQ_MANAGER,
    Role.SUPER_ADMIN,
  )
  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.lifecycle.updateStatus(id, dto, toActor(user));
  }

  @Roles(
    Role.CASHIER,
    Role.WAITER,
    Role.BRANCH_MANAGER,
    Role.HQ_MANAGER,
    Role.SUPER_ADMIN,
  )
  @Patch(':id/handover')
  handover(
    @Param('id') id: string,
    @Body() dto: HandoverOrderDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.lifecycle.handover(id, toActor(user), dto);
  }

  @Roles(Role.CUSTOMER)
  @Post(':id/cancel')
  cancel(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.lifecycle.cancel(id, user.sub);
  }

  @Roles(
    Role.WAITER,
    Role.CASHIER,
    Role.BRANCH_MANAGER,
    Role.HQ_MANAGER,
    Role.SUPER_ADMIN,
  )
  @Patch(':id/table')
  assignTable(
    @Param('id') id: string,
    @Body() dto: AssignTableDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.lifecycle.assignTable(id, dto.tableId, toActor(user));
  }
}
