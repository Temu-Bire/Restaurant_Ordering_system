import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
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
import { CreateSupplierDto } from './dto/create-supplier.dto.js';
import { UpdateSupplierDto } from './dto/update-supplier.dto.js';
import { SuppliersService } from './suppliers.service.js';

@ApiTags('suppliers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get()
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async findAll() {
    return this.suppliers.findAll();
  }

  @Get(':id')
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async findOne(@Param('id') id: string) {
    return this.suppliers.findOne(id);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.HQ_MANAGER, Role.BRANCH_MANAGER)
  async create(@Body() dto: CreateSupplierDto) {
    return this.suppliers.create(dto);
  }

  @Patch(':id')
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateSupplierDto,
  ) {
    return this.suppliers.update(id, dto);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async remove(@Param('id') id: string) {
    return this.suppliers.delete(id);
  }
}
﻿
