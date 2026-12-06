import {
  IsString,
  IsOptional,
  IsNumber,
  IsInt,
  Min,
  Max,
  IsEnum,
  IsUUID,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LoyaltyTransactionType } from '@prisma/client-engagement';

export class CreateLoyaltyAccountDto {
  @ApiProperty({ description: 'User ID from Identity Service' })
  @IsUUID()
  userId: string;

  @ApiProperty({ description: 'Branch ID from Catalog Service' })
  @IsUUID()
  branchId: string;

  @ApiPropertyOptional({ description: 'Initial tier' })
  @IsOptional()
  @IsString()
  tier?: string;

  @ApiPropertyOptional({ description: 'Initial points balance', default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  pointsBalance?: number;
}

export class UpdateLoyaltyAccountDto {
  @ApiPropertyOptional({ description: 'Updated tier' })
  @IsOptional()
  @IsString()
  tier?: string;

  @ApiPropertyOptional({ description: 'Active status' })
  @IsOptional()
  isActive?: boolean;
}

export class LoyaltyAccountQueryDto {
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

  @ApiPropertyOptional({ description: 'Filter by user ID' })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional({ description: 'Filter by active status' })
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Search by tier' })
  @IsOptional()
  @IsString()
  search?: string;
}

export class CreateLoyaltyTransactionDto {
  @ApiProperty({ description: 'Loyalty account ID' })
  @IsUUID()
  loyaltyAccountId: string;

  @ApiProperty({ description: 'Branch ID' })
  @IsUUID()
  branchId: string;

  @ApiPropertyOptional({ description: 'Order ID (for earned points)' })
  @IsOptional()
  @IsUUID()
  orderId?: string;

  @ApiProperty({ description: 'Transaction type', enum: LoyaltyTransactionType })
  @IsEnum(LoyaltyTransactionType)
  type: LoyaltyTransactionType;

  @ApiProperty({ description: 'Points amount (positive for earned, negative for redeemed)' })
  @IsInt()
  points: number;

  @ApiProperty({ description: 'Transaction description' })
  @IsString()
  description: string;

  @ApiPropertyOptional({ description: 'Idempotency reference ID' })
  @IsOptional()
  @IsString()
  referenceId?: string;
}

export class LoyaltyTransactionQueryDto {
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

  @ApiPropertyOptional({ description: 'Filter by loyalty account ID' })
  @IsOptional()
  @IsUUID()
  loyaltyAccountId?: string;

  @ApiPropertyOptional({ description: 'Filter by branch ID' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ description: 'Filter by order ID' })
  @IsOptional()
  @IsUUID()
  orderId?: string;

  @ApiPropertyOptional({ description: 'Filter by transaction type', enum: LoyaltyTransactionType })
  @IsOptional()
  @IsEnum(LoyaltyTransactionType)
  type?: LoyaltyTransactionType;

  @ApiPropertyOptional({ description: 'Filter by start date' })
  @IsOptional()
  @IsString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Filter by end date' })
  @IsOptional()
  @IsString()
  endDate?: string;
}

export class LoyaltyAccountResponse {
  @ApiProperty()
  id: string;

  @ApiProperty()
  userId: string;

  @ApiProperty()
  branchId: string;

  @ApiProperty()
  pointsBalance: number;

  @ApiPropertyOptional()
  tier?: string;

  @ApiProperty()
  isActive: boolean;

  @ApiProperty()
  createdAt: string;

  @ApiProperty()
  updatedAt: string;
}

export class LoyaltyTransactionResponse {
  @ApiProperty()
  id: string;

  @ApiProperty()
  loyaltyAccountId: string;

  @ApiProperty()
  branchId: string;

  @ApiPropertyOptional()
  orderId?: string;

  @ApiProperty({ enum: LoyaltyTransactionType })
  type: LoyaltyTransactionType;

  @ApiProperty()
  points: number;

  @ApiProperty()
  description: string;

  @ApiPropertyOptional()
  referenceId?: string;

  @ApiProperty()
  createdAt: string;
}