import {
  Body,
  Controller,
  Delete,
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
import { ReceiveStockDto } from './dto/receive-stock.dto.js';
import { AdjustStockDto } from './dto/adjust-stock.dto.js';
import { DeductStockDto } from './dto/deduct-stock.dto.js';
import { ReserveStockDto } from './dto/reserve-stock.dto.js';
import { ReleaseStockDto } from './dto/release-stock.dto.js';
import { TransferStockDto } from './dto/transfer-stock.dto.js';
import { StockService } from './stock.service.js';

@ApiTags('stock')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('inventory/stock')
export class StockController {
  constructor(private readonly stock: StockService) {}

  @Post(':ingredientId/receive')
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async receive(
    @Param('ingredientId') ingredientId: string,
    @Body() dto: ReceiveStockDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = this.resolveBranchId(user);
    return this.stock.receiveStock(ingredientId, dto, branchId, user.sub, user.email);
  }

  @Post(':ingredientId/adjust')
  @Roles(Role.SUPER_ADMIN, Role.HQ_MANAGER, Role.BRANCH_MANAGER)
  async adjust(
    @Param('ingredientId') ingredientId: string,
    @Body() dto: AdjustStockDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = this.resolveBranchId(user);
    return this.stock.adjustStock(ingredientId, dto, branchId, user.sub, user.email);
  }

  @Post(':ingredientId/deduct')
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async deduct(
    @Param('ingredientId') ingredientId: string,
    @Body() dto: DeductStockDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = this.resolveBranchId(user);
    return this.stock.deductStock(ingredientId, dto, branchId, user.sub, user.email);
  }

  @Post(':ingredientId/reserve')
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async reserve(
    @Param('ingredientId') ingredientId: string,
    @Body() dto: ReserveStockDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = this.resolveBranchId(user);
    return this.stock.reserveStock(ingredientId, dto, branchId, user.sub, user.email);
  }

  @Post(':ingredientId/release')
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async release(
    @Param('ingredientId') ingredientId: string,
    @Body() dto: ReleaseStockDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = this.resolveBranchId(user);
    return this.stock.releaseStock(ingredientId, dto, branchId, user.sub, user.email);
  }

  @Post('transfer')
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async transfer(
    @Body() dto: TransferStockDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = this.resolveBranchId(user);
    if (dto.sourceBranchId !== branchId && user.globalRole !== Role.SUPER_ADMIN && user.globalRole !== Role.HQ_MANAGER) {
      throw new Error('Can only transfer from your own branch unless SUPER_ADMIN or HQ_MANAGER');
    }
    return this.stock.transferStock(dto, branchId, user.sub, user.email);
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
