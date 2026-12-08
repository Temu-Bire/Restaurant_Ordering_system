import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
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
import {
  CurrentBranch,
  CurrentUser,
  Roles,
} from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import {
  CreateReservationDto,
  UpdateReservationDto,
} from './dto/reservation.dto.js';
import {
  ReservationsService,
  type ReservationActor,
} from './reservations.service.js';

function toActor(user: JwtPayload): ReservationActor {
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

@ApiTags('reservations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('reservations')
export class ReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  @Roles(
    Role.CUSTOMER,
    Role.WAITER,
    Role.CASHIER,
    Role.BRANCH_MANAGER,
    Role.HQ_MANAGER,
    Role.SUPER_ADMIN,
  )
  @Get()
  findAll(
    @CurrentUser() user: JwtPayload,
    @CurrentBranch() headerBranchId?: string,
    @Query('branchId') queryBranchId?: string,
    @Query('status') status?: string,
  ) {
    return this.reservations.findAll(toActor(user), {
      branchId: resolveBranchId(headerBranchId, queryBranchId, user),
      status,
    });
  }

  @Roles(
    Role.CUSTOMER,
    Role.WAITER,
    Role.CASHIER,
    Role.BRANCH_MANAGER,
    Role.HQ_MANAGER,
    Role.SUPER_ADMIN,
  )
  @Post()
  create(
    @Body() dto: CreateReservationDto,
    @CurrentUser() user: JwtPayload,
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
    return this.reservations.create(toActor(user), branchId, dto);
  }

  @Roles(
    Role.CUSTOMER,
    Role.WAITER,
    Role.CASHIER,
    Role.BRANCH_MANAGER,
    Role.HQ_MANAGER,
    Role.SUPER_ADMIN,
  )
  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.reservations.findOne(id, toActor(user));
  }

  @Roles(
    Role.CUSTOMER,
    Role.WAITER,
    Role.CASHIER,
    Role.BRANCH_MANAGER,
    Role.HQ_MANAGER,
    Role.SUPER_ADMIN,
  )
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReservationDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.reservations.update(id, toActor(user), dto);
  }

  @Roles(
    Role.CUSTOMER,
    Role.WAITER,
    Role.CASHIER,
    Role.BRANCH_MANAGER,
    Role.HQ_MANAGER,
    Role.SUPER_ADMIN,
  )
  @Delete(':id')
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.reservations.cancel(id, toActor(user));
  }
}
