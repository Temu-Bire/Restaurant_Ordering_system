import {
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
import { CurrentBranch, CurrentUser, Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import {
  CreateDeliveryTierDto,
  DeliveryQuoteDto,
  UpdateDeliveryConfigDto,
  UpdateDeliveryTierDto,
} from './dto/delivery.dto.js';
import { DeliveryService } from './delivery.service.js';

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

@ApiTags('delivery')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('delivery')
export class DeliveryController {
  constructor(private readonly delivery: DeliveryService) {}

  @Public()
  @Get('config')
  getConfig(
    @CurrentBranch() headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
  ) {
    return this.delivery.getConfig(headerBranchId || queryBranchId);
  }

  @ApiBearerAuth()
  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Patch('config')
  updateConfig(
    @Body() dto: UpdateDeliveryConfigDto,
    @CurrentUser() user: JwtPayload,
    @CurrentBranch() headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
  ) {
    return this.delivery.updateConfig(
      resolveBranchId(headerBranchId, queryBranchId, user),
      dto,
    );
  }

  @Public()
  @Get('tiers')
  getTiers(
    @CurrentBranch() headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
  ) {
    return this.delivery.getTiers(headerBranchId || queryBranchId);
  }

  @ApiBearerAuth()
  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Post('tiers')
  createTier(
    @Body() dto: CreateDeliveryTierDto,
    @CurrentUser() user: JwtPayload,
    @CurrentBranch() headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
  ) {
    return this.delivery.createTier(
      resolveBranchId(headerBranchId, queryBranchId, user),
      dto,
    );
  }

  @ApiBearerAuth()
  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @Patch('tiers/:id')
  updateTier(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDeliveryTierDto,
    @CurrentUser() user: JwtPayload,
    @CurrentBranch() headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
  ) {
    return this.delivery.updateTier(
      id,
      dto,
      resolveBranchId(headerBranchId, queryBranchId, user),
    );
  }

  @ApiBearerAuth()
  @Roles(Role.BRANCH_MANAGER, Role.HQ_MANAGER, Role.SUPER_ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('tiers/:id')
  deleteTier(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
    @CurrentBranch() headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
  ) {
    return this.delivery.deleteTier(
      id,
      resolveBranchId(headerBranchId, queryBranchId, user),
    );
  }

  @Public()
  @Post('quote')
  calculateQuote(
    @Body() dto: DeliveryQuoteDto,
    @CurrentBranch() headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
  ) {
    return this.delivery.calculateQuote({
      latitude: dto.latitude,
      longitude: dto.longitude,
      subtotal: dto.subtotal,
      branchId: headerBranchId || queryBranchId,
    });
  }
}
