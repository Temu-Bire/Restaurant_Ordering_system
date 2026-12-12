import {
  Body,
  Controller,
  Get,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { JwtPayload } from '@app/contracts/roles.js';
import { Role as RoleEnum } from '@app/contracts/roles.js';
import { Public } from '@app/common/auth/public.decorator.js';
import { Roles } from '@app/common/auth/roles.decorator.js';
import { CurrentUser } from '@app/common/auth/current-user.decorator.js';
import { SettingsService } from './settings.service.js';
import { UpdateSettingsDto } from './dto/update-settings.dto.js';

@ApiTags('settings')
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Public()
  @Get()
  get(@CurrentUser() user: JwtPayload) {
    return this.settings.get(user?.sub ?? 'system');
  }

  @Public()
  @Get('delivery-quote')
  deliveryQuote(
    @Query('distanceKm') distanceKm?: string,
    @Query('amount') amount?: string,
  ) {
    return this.settings.getDeliveryQuote(
      distanceKm !== undefined ? Number(distanceKm) : undefined,
      amount !== undefined ? Number(amount) : undefined,
    );
  }

  @ApiBearerAuth()
  @Roles(RoleEnum.ADMIN)
  @Patch()
  update(@Body() dto: UpdateSettingsDto, @CurrentUser() user: JwtPayload) {
    return this.settings.update(dto, user.sub);
  }
}
