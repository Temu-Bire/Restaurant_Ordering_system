import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { TableStatus } from '@prisma/client-catalog';

const normalizeStatus = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

export class CreateTableDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  seats: number;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(80)
  section?: string;

  @IsOptional()
  @Transform(normalizeStatus)
  @IsEnum(TableStatus)
  status?: TableStatus;
}

export class UpdateTableDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  seats?: number;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(80)
  section?: string;

  @IsOptional()
  @Transform(normalizeStatus)
  @IsEnum(TableStatus)
  status?: TableStatus;
}

export class UpdateTableStatusDto {
  @Transform(normalizeStatus)
  @IsEnum(TableStatus)
  status: TableStatus;
}

export class TableOccupancyDto {
  @IsString()
  @IsNotEmpty()
  orderId: string;

  @IsBoolean()
  occupied: boolean;
}
