import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiTags,
} from '@nestjs/swagger';
import {
  BranchRoleGuard,
  CurrentUser,
  Roles,
  JwtAuthGuard,
} from '@app/common/auth';
import { Role, type JwtPayload } from '@app/contracts/roles.js';
import { UseGuards } from '@nestjs/common';
import { CreatePurchaseOrderDto } from './dto/create-purchase-order.dto.js';
import { ReceivePurchaseOrderDto } from './dto/receive-purchase-order.dto.js';
import { PurchaseOrdersService } from './purchase-orders.service.js';

@ApiTags('purchase-orders')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('purchase-orders')
export class PurchaseOrdersController {
  constructor(private readonly purchaseOrders: PurchaseOrdersService) {}

  @Get()
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async findAll(
    @Query('branchId') branchId?: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.purchaseOrders.findAll(branchId);
  }

  @Get(':id')
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async findOne(@Param('id') id: string) {
    return this.purchaseOrders.findOne(id);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.HQ_MANAGER, Role.BRANCH_MANAGER)
  async create(
    @Body() dto: CreatePurchaseOrderDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = dto.branchId ?? this.resolveBranchId(user);
    return this.purchaseOrders.create(dto, branchId, user.sub, user.email);
  }

  @Post(':id/receive')
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async receive(
    @Param('id') id: string,
    @Body() dto: ReceivePurchaseOrderDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = this.resolveBranchId(user);
    return this.purchaseOrders.receive(id, dto, branchId, user.sub, user.email);
  }

  @Patch(':id/status')
  @Roles(Role.SUPER_ADMIN, Role.HQ_MANAGER, Role.BRANCH_MANAGER)
  async updateStatus(
    @Param('id') id: string,
    @Body('status') status: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = this.resolveBranchId(user);
    return this.purchaseOrders.updateStatus(id, status, branchId);
  }

  private resolveBranchId(user: JwtPayload): string {
    const defaultMembership = user.branchMemberships?.find((m) => m.isDefault);
    if (defaultMembership) return defaultMembership.branchId;
    const first = user.branchMemberships?.[0];
    if (first) return first.branchId;
    throw new Error('User has no branch membership');
  }
}
﻿
