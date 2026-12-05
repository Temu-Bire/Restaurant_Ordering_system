import { IsOptional, IsNumber, IsBoolean, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateBranchFoodOverrideDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100000)
  price?: number;

  @IsOptional()
  @IsBoolean()
  isManuallyAvailable?: boolean;
}