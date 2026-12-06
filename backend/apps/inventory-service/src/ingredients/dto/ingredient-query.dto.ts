import { IsEnum, IsOptional, IsString } from 'class-validator';
import { InventoryCategory, InventoryStatus } from '@prisma/client';

export class IngredientQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(InventoryCategory)
  category?: InventoryCategory;

  @IsOptional()
  @IsEnum(InventoryStatus)
  status?: string;

  @IsOptional()
  @IsString()
  stockStatus?: 'in_stock' | 'low_stock' | 'out_of_stock';

  @IsOptional()
  @IsString()
  branchId?: string;
}
﻿
