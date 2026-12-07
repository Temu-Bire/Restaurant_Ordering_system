import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { AddressesService } from './addresses.service.js';
import { JwtAuthGuard } from '@app/common/auth/jwt-auth.guard.js';
import { CurrentUser } from '@app/common/auth/current-user.decorator.js';
import type { JwtPayload } from '@app/contracts/roles.js';

@Controller('addresses')
export class AddressesController {
  constructor(private readonly addressesService: AddressesService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  async create(
    @CurrentUser() user: JwtPayload,
    @Body() data: any,
  ) {
    return this.addressesService.create(user.sub, data);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  async list(@CurrentUser() user: JwtPayload) {
    return this.addressesService.list(user.sub);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async findById(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.addressesService.findById(id, user.sub);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  async update(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Body() data: any,
  ) {
    return this.addressesService.update(id, user.sub, data);
  }

  @Patch(':id/default')
  @UseGuards(JwtAuthGuard)
  async setDefault(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.addressesService.setDefault(id, user.sub);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.addressesService.remove(id, user.sub);
  }
}
