import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class RecipeLineDto {
  @IsString()
  ingredientId: string;

  @IsNumber()
  quantity: number;
}

export class SaveRecipeDto {
  @IsOptional()
  @IsString()
  branchId?: string;

  @IsString()
  foodName: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecipeLineDto)
  lines: RecipeLineDto[];
}