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
import { ReviewStatus } from '@prisma/client-engagement';

export class CreateReviewDto {
  @ApiProperty({ description: 'Food ID from Catalog Service' })
  @IsUUID()
  foodId: string;

  @ApiProperty({ description: 'Order ID from Order Service' })
  @IsUUID()
  orderId: string;

  @ApiProperty({ description: 'Order Item ID from Order Service' })
  @IsUUID()
  orderItemId: string;

  @ApiProperty({ description: 'User ID from Identity Service' })
  @IsUUID()
  userId: string;

  @ApiProperty({ description: 'User name (snapshot)' })
  @IsString()
  userName: string;

  @ApiProperty({ description: 'Rating (1-5)', minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @ApiPropertyOptional({ description: 'Review comment' })
  @IsOptional()
  @IsString()
  comment?: string;

  @ApiProperty({ description: 'Branch ID from Catalog Service' })
  @IsUUID()
  branchId: string;
}

export class UpdateReviewDto {
  @ApiPropertyOptional({ description: 'Rating (1-5)', minimum: 1, maximum: 5 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;

  @ApiPropertyOptional({ description: 'Review comment' })
  @IsOptional()
  @IsString()
  comment?: string;
}

export class ModerateReviewDto {
  @ApiProperty({ description: 'Moderation action: true to hide, false to restore' })
  isHidden: boolean;

  @ApiPropertyOptional({ description: 'Reason for moderation' })
  @IsOptional()
  @IsString()
  moderationReason?: string;
}

export class ReviewQueryDto {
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

  @ApiPropertyOptional({ description: 'Filter by food ID' })
  @IsOptional()
  @IsUUID()
  foodId?: string;

  @ApiPropertyOptional({ description: 'Filter by order ID' })
  @IsOptional()
  @IsUUID()
  orderId?: string;

  @ApiPropertyOptional({ description: 'Filter by user ID' })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional({ description: 'Filter by branch ID' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ description: 'Filter by status', enum: ReviewStatus })
  @IsOptional()
  @IsEnum(ReviewStatus)
  status?: ReviewStatus;

  @ApiPropertyOptional({ description: 'Filter by rating' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;
}

export class ReviewResponse {
  @ApiProperty()
  id: string;

  @ApiProperty()
  foodId: string;

  @ApiProperty()
  orderId: string;

  @ApiProperty()
  orderItemId: string;

  @ApiProperty()
  userId: string;

  @ApiProperty()
  userName: string;

  @ApiProperty()
  rating: number;

  @ApiPropertyOptional()
  comment?: string;

  @ApiProperty()
  branchId: string;

  @ApiProperty({ enum: ReviewStatus })
  status: ReviewStatus;

  @ApiPropertyOptional()
  moderatedById?: string;

  @ApiPropertyOptional()
  moderatedByName?: string;

  @ApiPropertyOptional()
  moderationReason?: string;

  @ApiProperty()
  createdAt: string;

  @ApiProperty()
  updatedAt: string;

  @ApiPropertyOptional()
  moderatedAt?: string;
}

export class ReviewSummaryResponse {
  @ApiProperty()
  foodId: string;

  @ApiProperty()
  averageRating: number;

  @ApiProperty()
  totalReviews: number;

  @ApiProperty()
  ratingDistribution: Record<number, number>;
}