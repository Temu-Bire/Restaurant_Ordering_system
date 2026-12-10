import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsUUID, Min, ValidateNested } from 'class-validator';

export class RecipeLineDto {
  @IsUUID()
  ingredientId: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  quantity: number;
}

export class SaveRecipeDto {
  @IsUUID()
  foodId: string;

  @IsString()
  foodName: string;

  @IsOptional()
  @IsString()
  branchId?: string;

  @ValidateNested({ each: true })
  @Type(() => RecipeLineDto)
  lines: RecipeLineDto[];
}
﻿
