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
import {
  UseGuards,
} from '@nestjs/common';
import { CreateIngredientDto } from './dto/create-ingredient.dto.js';
import { UpdateIngredientDto } from './dto/update-ingredient.dto.js';
import { IngredientQueryDto } from './dto/ingredient-query.dto.js';
import { IngredientsService } from './ingredients.service.js';

@ApiTags('ingredients')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('inventory')
export class IngredientsController {
  constructor(private readonly ingredients: IngredientsService) {}

  @Get()
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async findAll(
    @Query() query: IngredientQueryDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = query.branchId ?? this.resolveBranchId(user);
    return this.ingredients.findAll({ ...query, branchId });
  }

  @Get(':id')
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async findOne(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = this.resolveBranchId(user);
    const item = await this.ingredients.findOne(id);
    if (item.branchId !== branchId && user.globalRole !== Role.SUPER_ADMIN && user.globalRole !== Role.HQ_MANAGER) {
      throw new Error('Access denied: ingredient does not belong to your branch');
    }
    return item;
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.HQ_MANAGER, Role.BRANCH_MANAGER)
  async create(
    @Body() dto: CreateIngredientDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = this.resolveBranchId(user);
    return this.ingredients.create(dto, branchId, user.sub, user.email);
  }

  @Patch(':id')
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateIngredientDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = this.resolveBranchId(user);
    return this.ingredients.update(id, dto, branchId);
  }

  @Patch(':id/status')
  @Roles(Role.SUPER_ADMIN, Role.HQ_MANAGER, Role.BRANCH_MANAGER)
  async toggleStatus(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = this.resolveBranchId(user);
    return this.ingredients.toggleStatus(id, branchId);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.HQ_MANAGER, Role.BRANCH_MANAGER)
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = this.resolveBranchId(user);
    return this.ingredients.remove(id, branchId);
  }

  private resolveBranchId(user: JwtPayload): string {
    const defaultMembership = user.branchMemberships?.find((m) => m.isDefault);
    if (defaultMembership) {
      return defaultMembership.branchId;
    }
    const first = user.branchMemberships?.[0];
    if (first) {
      return first.branchId;
    }
    throw new Error('User has no branch membership');
  }
}
﻿
