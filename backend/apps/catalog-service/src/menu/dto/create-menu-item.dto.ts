import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { FulfillmentType } from '@app/contracts/events.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateMenuItemDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  description?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100000)
  price: number;

  @IsUUID()
  categoryId: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  availableQuantity?: number | null;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  /**
   * How this product is fulfilled: PREPARED (kitchen) or READY_TO_SERVE
   * (waiter, bypasses kitchen). Defaults to PREPARED.
   */
  @IsOptional()
  fulfillmentType?: FulfillmentType;
}

export class ReserveQuantityDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity: number;
}
