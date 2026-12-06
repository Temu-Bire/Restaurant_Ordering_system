import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client-engagement';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  CreateReviewDto,
  UpdateReviewDto,
  ModerateReviewDto,
  ReviewQueryDto,
  ReviewResponse,
  ReviewSummaryResponse,
} from './dto/review.dto.js';

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  private toResponse(review: any): ReviewResponse {
    return {
      id: review.id,
      foodId: review.foodId,
      orderId: review.orderId,
      orderItemId: review.orderItemId,
      userId: review.userId,
      userName: review.userName,
      rating: review.rating,
      comment: review.comment ?? undefined,
      branchId: review.branchId,
      status: review.status,
      moderatedById: review.moderatedById ?? undefined,
      moderatedByName: review.moderatedByName ?? undefined,
      moderationReason: review.moderationReason ?? undefined,
      createdAt: review.createdAt.toISOString(),
      updatedAt: review.updatedAt.toISOString(),
      moderatedAt: review.moderatedAt?.toISOString() ?? undefined,
    };
  }

  async create(dto: CreateReviewDto): Promise<ReviewResponse> {
    // Check if user already reviewed this order item
    const existing = await this.prisma.review.findUnique({
      where: { orderItemId_userId: { orderItemId: dto.orderItemId, userId: dto.userId } },
    });
    if (existing) {
      throw new BadRequestException('You have already reviewed this order item');
    }

    // Create review with PENDING status (requires moderation)
    const review = await this.prisma.review.create({
      data: {
        foodId: dto.foodId,
        orderId: dto.orderId,
        orderItemId: dto.orderItemId,
        userId: dto.userId,
        userName: dto.userName,
        rating: dto.rating,
        comment: dto.comment,
        branchId: dto.branchId,
        status: 'PENDING',
      },
    });

    return this.toResponse(review);
  }

  async findAll(query: ReviewQueryDto): Promise<{ data: ReviewResponse[]; meta: any }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.ReviewWhereInput = {};

    if (query.foodId) where.foodId = query.foodId;
    if (query.orderId) where.orderId = query.orderId;
    if (query.userId) where.userId = query.userId;
    if (query.branchId) where.branchId = query.branchId;
    if (query.status) where.status = query.status;
    if (query.rating) where.rating = query.rating;

    const [reviews, total] = await this.prisma.$transaction([
      this.prisma.review.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.review.count({ where }),
    ]);

    return {
      data: reviews.map(this.toResponse),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string): Promise<ReviewResponse | null> {
    const review = await this.prisma.review.findUnique({ where: { id } });
    return review ? this.toResponse(review) : null;
  }

  async findByFoodId(foodId: string, status?: string): Promise<ReviewResponse[]> {
    const where: Prisma.ReviewWhereInput = { foodId };
    if (status) where.status = status as any;
    
    const reviews = await this.prisma.review.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    return reviews.map(this.toResponse);
  }

  async findMyReviews(userId: string): Promise<ReviewResponse[]> {
    const reviews = await this.prisma.review.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return reviews.map(this.toResponse);
  }

  async findEligibleItems(userId: string): Promise<Array<{ orderId: string; orderItemId: string; foodId: string; foodName: string; orderNumber: number }>> {
    // This would typically be an HTTP call to Order Service
    // For now, return empty array - the gateway will aggregate
    return [];
  }

  async getSummary(foodId: string): Promise<ReviewSummaryResponse> {
    const reviews = await this.prisma.review.findMany({
      where: { foodId, status: 'APPROVED' },
    });

    const totalReviews = reviews.length;
    const averageRating = totalReviews > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews
      : 0;

    const ratingDistribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    reviews.forEach((r) => {
      ratingDistribution[r.rating] = (ratingDistribution[r.rating] || 0) + 1;
    });

    return {
      foodId,
      averageRating: Math.round(averageRating * 10) / 10,
      totalReviews,
      ratingDistribution,
    };
  }

  async update(id: string, userId: string, dto: UpdateReviewDto): Promise<ReviewResponse> {
    const review = await this.prisma.review.findUnique({ where: { id } });
    if (!review) {
      throw new NotFoundException('Review not found');
    }

    // Only the owner can update their review
    if (review.userId !== userId) {
      throw new ForbiddenException('You can only update your own reviews');
    }

    // Can only update if still pending or approved
    if (review.status === 'HIDDEN' || review.status === 'REJECTED') {
      throw new BadRequestException('Cannot update a moderated review');
    }

    const updated = await this.prisma.review.update({
      where: { id },
      data: {
        rating: dto.rating,
        comment: dto.comment,
      },
    });

    return this.toResponse(updated);
  }

  async delete(id: string, userId: string, userRole: string): Promise<void> {
    const review = await this.prisma.review.findUnique({ where: { id } });
    if (!review) {
      throw new NotFoundException('Review not found');
    }

    // Owner can delete, admins can delete
    const isOwner = review.userId === userId;
    const isAdmin = ['SUPER_ADMIN', 'HQ_MANAGER', 'BRANCH_MANAGER'].includes(userRole);
    
    if (!isOwner && !isAdmin) {
      throw new ForbiddenException('You can only delete your own reviews');
    }

    await this.prisma.review.delete({ where: { id } });
  }

  async moderate(id: string, moderatorId: string, moderatorName: string, dto: ModerateReviewDto): Promise<ReviewResponse> {
    const review = await this.prisma.review.findUnique({ where: { id } });
    if (!review) {
      throw new NotFoundException('Review not found');
    }

    const newStatus = dto.isHidden ? 'HIDDEN' : 'APPROVED';

    const updated = await this.prisma.review.update({
      where: { id },
      data: {
        status: newStatus,
        moderatedById: moderatorId,
        moderatedByName: moderatorName,
        moderationReason: dto.moderationReason,
        moderatedAt: new Date(),
      },
    });

    return this.toResponse(updated);
  }
}