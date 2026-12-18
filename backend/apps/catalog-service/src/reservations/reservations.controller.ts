import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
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

/**
 * Reservations are internal table-hold records created by Order Service during
 * checkout. They are not directly exposed through the public gateway; callers
 * must present the shared internal service token.
 */
function assertInternalService(token?: string) {
  const expected = process.env.INTERNAL_API_TOKEN;
  if (!expected || token !== expected) {
    throw new ForbiddenException(
      'Reservations are managed through order checkout',
    );
  }
}

@ApiTags('reservations')
@ApiBearerAuth()
@Controller('reservations')
export class ReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  @Roles(Role.CUSTOMER, Role.WAITER, Role.ADMIN)
  @Get()
  findAll(
    @CurrentUser() user: JwtPayload,
    @Headers('x-internal-token') token?: string,
    @Query('status') status?: string,
  ) {
    assertInternalService(token);
    return this.reservations.findAll(toActor(user), { status });
  }

  @Roles(Role.CUSTOMER, Role.WAITER, Role.ADMIN)
  @Post()
  create(
    @Body() dto: CreateReservationDto,
    @CurrentUser() user: JwtPayload,
    @Headers('x-internal-token') token?: string,
  ) {
    assertInternalService(token);
    return this.reservations.create(toActor(user), dto);
  }

  @Roles(Role.CUSTOMER, Role.WAITER, Role.ADMIN)
  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
    @Headers('x-internal-token') token?: string,
  ) {
    assertInternalService(token);
    return this.reservations.findOne(id, toActor(user));
  }

  @Roles(Role.CUSTOMER, Role.WAITER, Role.ADMIN)
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateReservationDto,
    @Headers('x-internal-token') token?: string,
  ) {
    assertInternalService(token);
    return this.reservations.update(id, toActor(user), dto);
  }

  @Roles(Role.CUSTOMER, Role.WAITER, Role.ADMIN)
  @Delete(':id')
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
    @Headers('x-internal-token') token?: string,
  ) {
    assertInternalService(token);
    return this.reservations.cancel(id, toActor(user));
  }
}
