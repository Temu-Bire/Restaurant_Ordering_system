import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { JwtPayload } from '@app/contracts/roles.js';
import { Role } from '@app/contracts/roles.js';
import { Roles } from '@app/common/auth/roles.decorator.js';
import { CurrentUser } from '@app/common/auth/current-user.decorator.js';
import {
  CreateReservationDto,
  UpdateReservationDto,
} from './dto/reservation.dto.js';
import { ReservationsService } from './reservations.service.js';

function toActor(user: JwtPayload) {
  return {
    id: user.sub,
    globalRole: user.globalRole,
    email: user.email,
  };
}

@ApiTags('reservations')
@ApiBearerAuth()
@Controller('reservations')
export class ReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  @Roles(Role.CUSTOMER, Role.WAITER, Role.ADMIN)
  @Get()
  findAll(@CurrentUser() user: JwtPayload, @Query('status') status?: string) {
    return this.reservations.findAll(toActor(user), { status });
  }

  @Roles(Role.CUSTOMER, Role.WAITER, Role.ADMIN)
  @Post()
  create(@Body() dto: CreateReservationDto, @CurrentUser() user: JwtPayload) {
    return this.reservations.create(toActor(user), dto);
  }

  @Roles(Role.CUSTOMER, Role.WAITER, Role.ADMIN)
  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.reservations.findOne(id, toActor(user));
  }

  @Roles(Role.CUSTOMER, Role.WAITER, Role.ADMIN)
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateReservationDto,
  ) {
    return this.reservations.update(id, toActor(user), dto);
  }

  @Roles(Role.CUSTOMER, Role.WAITER, Role.ADMIN)
  @Delete(':id')
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.reservations.cancel(id, toActor(user));
  }
}
