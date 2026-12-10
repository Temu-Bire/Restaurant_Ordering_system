import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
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
import { SaveRecipeDto } from './dto/save-recipe.dto.js';
import { RecipesService } from './recipes.service.js';

@ApiTags('recipes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('inventory/recipes')
export class RecipesController {
  constructor(private readonly recipes: RecipesService) {}

  @Get()
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async findAll(
    @Query('branchId') branchId?: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const resolvedBranchId = branchId ?? this.resolveBranchId(user);
    return this.recipes.findAll(resolvedBranchId);
  }

  @Get(':foodId')
  @Roles(Role.INVENTORY_CLERK, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  async getRecipe(
    @Param('foodId') foodId: string,
    @Query('branchId') branchId?: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const resolvedBranchId = branchId ?? this.resolveBranchId(user);
    return this.recipes.getRecipe(foodId, resolvedBranchId);
  }

  @Put(':foodId')
  @Roles(Role.SUPER_ADMIN, Role.HQ_MANAGER, Role.BRANCH_MANAGER)
  async saveRecipe(
    @Param('foodId') foodId: string,
    @Body() dto: SaveRecipeDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const branchId = dto.branchId ?? this.resolveBranchId(user);
    return this.recipes.saveRecipe(foodId, { ...dto, branchId });
  }

  @Delete(':foodId/ingredients/:ingredientId')
  @Roles(Role.SUPER_ADMIN, Role.HQ_MANAGER, Role.BRANCH_MANAGER)
  async deleteRecipeLine(
    @Param('foodId') foodId: string,
    @Param('ingredientId') ingredientId: string,
    @Query('branchId') branchId?: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const resolvedBranchId = branchId ?? this.resolveBranchId(user);
    return this.recipes.deleteRecipeLine(foodId, ingredientId, resolvedBranchId);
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
