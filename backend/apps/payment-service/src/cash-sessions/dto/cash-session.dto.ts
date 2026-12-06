import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsString, Min, Max, MaxLength } from 'class-validator';

export class OpenCashSessionDto {
  @IsString()
  @MaxLength(500)
  notes?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  openingFloat: number;
}

export class CloseCashSessionDto {
  @IsString()
  @MaxLength(500)
  notes?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  closingFloat: number;
}