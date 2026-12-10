import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class AdjustStockDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  newStock: number;

  @IsString()
  @MaxLength(200)
  reason: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}
﻿
