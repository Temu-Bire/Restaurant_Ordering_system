import {
  IsString,
  IsOptional,
  IsNumber,
  IsInt,
  Min,
  Max,
  IsEnum,
  IsUUID,
  IsArray,
  IsDateString,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PromotionType } from '@prisma/client-engagement';

export class CreatePromotionDto {
  @ApiProperty({ description: 'Promotion name' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ description: 'Promotion description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ description: 'Promotion type', enum: PromotionType })
  @IsEnum(PromotionType)
  type: PromotionType;

  @ApiProperty({ description: 'Discount value (decimal string)', example: '10.00' })
  @IsString()
  value: string;

  @ApiPropertyOptional({ description: 'Promo code (optional)' })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiPropertyOptional({ description: 'Branch ID (null for global)' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiProperty({ description: 'Start date', example: '2024-01-01T00:00:00Z' })
  @IsDateString()
  startDate: string;

  @ApiProperty({ description: 'End date', example: '2024-12-31T23:59:59Z' })
  @IsDateString()
  endDate: string;

  @ApiPropertyOptional({ description: 'Maximum total uses' })
  @IsOptional()
  @IsInt()
  @Min(1)
  usageLimit?: number;

  @ApiPropertyOptional({ description: 'Minimum order value (decimal string)' })
  @IsOptional()
  @IsString()
  minOrderValue?: string;

  @ApiPropertyOptional({ description: 'Maximum discount amount (decimal string)' })
  @IsOptional()
  @IsString()
  maxDiscount?: string;

  @ApiPropertyOptional({ description: 'Applicable food IDs (empty = all)', type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  applicableFoodIds?: string[];
}

export class UpdatePromotionDto {
  @ApiPropertyOptional({ description: 'Promotion name' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ description: 'Promotion description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Promotion type', enum: PromotionType })
  @IsOptional()
  @IsEnum(PromotionType)
  type?: PromotionType;

  @ApiPropertyOptional({ description: 'Discount value (decimal string)' })
  @IsOptional()
  @IsString()
  value?: string;

  @ApiPropertyOptional({ description: 'Promo code' })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiPropertyOptional({ description: 'Branch ID' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ description: 'Start date' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'End date' })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Active status' })
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Maximum total uses' })
  @IsOptional()
  @IsInt()
  @Min(1)
  usageLimit?: number;

  @ApiPropertyOptional({ description: 'Minimum order value (decimal string)' })
  @IsOptional()
  @IsString()
  minOrderValue?: string;

  @ApiPropertyOptional({ description: 'Maximum discount amount (decimal string)' })
  @IsOptional()
  @IsString()
  maxDiscount?: string;

  @ApiPropertyOptional({ description: 'Applicable food IDs (empty = all)', type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  applicableFoodIds?: string[];
}

export class PromotionQueryDto {
  @ApiPropertyOptional({ description: 'Page number', default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ description: 'Items per page', default: 20 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ description: 'Filter by branch ID' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ description: 'Filter by active status' })
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Filter by promotion type', enum: PromotionType })
  @IsOptional()
  @IsEnum(PromotionType)
  type?: PromotionType;

  @ApiPropertyOptional({ description: 'Search by name' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Only currently valid promotions' })
  @IsOptional()
  validNow?: boolean;
}

export class PromotionResponse {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty({ enum: PromotionType })
  type: PromotionType;

  @ApiProperty()
  value: string;

  @ApiPropertyOptional()
  code?: string;

  @ApiPropertyOptional()
  branchId?: string;

  @ApiProperty()
  startDate: string;

  @ApiProperty()
  endDate: string;

  @ApiProperty()
  isActive: boolean;

  @ApiPropertyOptional()
  usageLimit?: number;

  @ApiProperty()
  usageCount: number;

  @ApiPropertyOptional()
  minOrderValue?: string;

  @ApiPropertyOptional()
  maxDiscount?: string;

  @ApiProperty({ type: [String] })
  applicableFoodIds: string[];

  @ApiProperty()
  createdAt: string;

  @ApiProperty()
  updatedAt: string;
}