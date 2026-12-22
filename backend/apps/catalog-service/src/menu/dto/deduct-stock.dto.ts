import { Transform, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class DeductStockDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity: number;

  @IsUUID()
  @IsNotEmpty()
  orderId: string;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class RestoreStockDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity: number;

  @IsUUID()
  @IsNotEmpty()
  orderId: string;

  @IsOptional()
  @IsString()
  reason?: string;
}
