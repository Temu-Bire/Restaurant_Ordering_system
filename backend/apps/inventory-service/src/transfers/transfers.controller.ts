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
import { CreateTransferDto } from './dto/create-transfer.dto.js';
import { ApproveTransferDto } from './dto/approve-transfer.dto.js';
import { ReceiveTransferDto } from './dto/receive-transfer.dto.js';
import { TransfersService } from './transfers.service.js';

@ApiTags('transfers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('transfers')
export class TransfersController {
  constructor(private readonly transfers: TransfersService) {}

  @Get()
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async findAll(
    @Query('branchId') branchId?: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.transfers.findAll(branchId);
  }

  @Get(':id')
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async findOne(@Param('id') id: string) {
    return this.transfers.findOne(id);
  }

  @Post()
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async create(
    @Body() dto: CreateTransferDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = this.resolveBranchId(user);
    return this.transfers.create(dto, branchId, user.sub, user.email);
  }

  @Patch(':id/approve')
  @Roles(Role.SUPER_ADMIN, Role.HQ_MANAGER, Role.BRANCH_MANAGER)
  async approve(
    @Param('id') id: string,
    @Body() dto: ApproveTransferDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = this.resolveBranchId(user);
    return this.transfers.approve(id, dto, branchId, user.sub, user.email);
  }

  @Patch(':id/receive')
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async receive(
    @Param('id') id: string,
    @Body() dto: ReceiveTransferDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = this.resolveBranchId(user);
    return this.transfers.receive(id, dto, branchId, user.sub, user.email);
  }

  @Patch(':id/cancel')
  @Roles(Role.SUPER_ADMIN, Role.HQ_MANAGER, Role.BRANCH_MANAGER)
  async cancel(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = this.resolveBranchId(user);
    return this.transfers.cancel(id, branchId);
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
