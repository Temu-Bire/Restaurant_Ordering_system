import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Query,
  Param,
  Delete,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { UsersService } from './users.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UserQueryDto } from './dto/user-query.dto.js';
import { JwtAuthGuard } from '@app/common/auth/jwt-auth.guard.js';
import { Roles } from '@app/common/auth/roles.decorator.js';
import { RolesGuard } from '@app/common/auth/roles.guard.js';
import { Role } from '@app/contracts/roles.js';
import { CurrentUser } from '@app/common/auth/current-user.decorator.js';
import type { JwtPayload } from '@app/contracts/roles.js';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() dto: CreateUserDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.usersService.create(dto, user.sub);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @Roles(Role.ADMIN)
  async list(@Query() query: UserQueryDto, @CurrentUser() user: JwtPayload) {
    return this.usersService.list(query, user.sub);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @Roles(Role.ADMIN)
  async findById(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.usersService.findById(id, user.sub);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @Roles(Role.ADMIN)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.usersService.update(id, dto, user.sub);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.usersService.remove(id, user.sub);
  }

  @Patch(':id/disable')
  @UseGuards(JwtAuthGuard)
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  async disable(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.usersService.disable(id, user.sub);
  }

  @Patch(':id/enable')
  @UseGuards(JwtAuthGuard)
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  async enable(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.usersService.enable(id, user.sub);
  }
}
