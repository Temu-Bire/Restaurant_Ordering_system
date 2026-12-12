import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service.js';
import { isPrismaError } from '../common/prisma-errors.js';
import {
  CreateReviewDto,
  ModerateReviewDto,
  UpdateReviewDto,
} from './dto/review.dto.js';

interface CompletedItem {
  orderId: string;
  orderItemId: string;
  foodId: string;
}

@Injectable()
export class ReviewsService {
  private readonly orderServiceUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    this.orderServiceUrl =
      config.get<string>('orderServiceUrl') ??
      process.env.ORDER_SERVICE_URL ??
      'http://localhost:3014';
  }

  private toResponse(review: any) {
    return {
      id: review.id,
      foodId: review.foodId,
      orderId: review.orderId,
      orderItemId: review.orderItemId,
      userId: review.userId,
      userName: review.userName,
      rating: review.rating,
      comment: review.comment ?? undefined,
      status: review.status,
      moderatedById: review.moderatedById ?? undefined,
      moderatedByName: review.moderatedByName ?? undefined,
      moderationReason: review.moderationReason ?? undefined,
      createdAt: review.createdAt.toISOString(),
      updatedAt: review.updatedAt.toISOString(),
      moderatedAt: review.moderatedAt?.toISOString() ?? undefined,
    };
  }

  async fetchCompletedItems(authorization?: string): Promise<CompletedItem[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    try {
      const res = await fetch(
        `${this.orderServiceUrl.replace(/\/$/, '')}/api/orders/mine/completed-items`,
        {
          headers: authorization ? { Authorization: authorization } : {},
          signal: controller.signal,
        },
      );
      if (!res.ok) {
        throw new BadGatewayException(
          `Order service completed-items returned ${res.status}`,
        );
      }
      const body: any = await res.json().catch(() => null);
      const items = Array.isArray(body) ? body : body?.data ?? [];
      return (Array.isArray(items) ? items : []).map((i: any) => ({
        orderId: i.orderId,
        orderItemId: i.orderItemId,
        foodId: i.foodId,
      }));
    } catch (error) {
      if (error instanceof BadGatewayException) throw error;
      throw new BadGatewayException('Order service is unavailable');
    } finally {
      clearTimeout(timer);
    }
  }

  async create(
    dto: CreateReviewDto,
    userId: string,
    userName: string,
    authorization?: string,
  ) {
    const food = await this.prisma.food.findUnique({ where: { id: dto.foodId } });
    if (!food) throw new NotFoundException('Menu item not found');

    const existing = await this.prisma.review.findUnique({
      where: { orderItemId_userId: { orderItemId: dto.orderItemId, userId } },
    });
    if (existing) {
      throw new ConflictException('You have already reviewed this order item');
    }

    const eligible = await this.fetchCompletedItems(authorization);
    const match = eligible.find(
      (i) =>
        i.orderItemId === dto.orderItemId &&
        i.foodId === dto.foodId &&
        i.orderId === dto.orderId,
    );
    if (!match) {
      throw new ForbiddenException(
        'You can only review items from your completed orders',
      );
    }

    try {
      const review = await this.prisma.review.create({
        data: {
          foodId: dto.foodId,
          orderId: dto.orderId,
          orderItemId: dto.orderItemId,
          userId,
          userName: dto.userName?.trim() || userName,
          rating: dto.rating,
          comment: dto.comment,
          status: 'APPROVED',
        },
      });
      return this.toResponse(review);
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException('You have already reviewed this order item');
      }
      throw error;
    }
  }

  async findAll(query: {
    page?: number;
    limit?: number;
    foodId?: string;
    orderId?: string;
    userId?: string;
    status?: string;
    rating?: number;
  }) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const where: any = {};
    if (query.foodId) where.foodId = query.foodId;
    if (query.orderId) where.orderId = query.orderId;
    if (query.userId) where.userId = query.userId;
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
      data: reviews.map((r) => this.toResponse(r)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string, requesterId?: string, isAdmin = false) {
    const review = await this.prisma.review.findUnique({ where: { id } });
    if (!review) throw new NotFoundException('Review not found');
    if (!isAdmin && requesterId && review.userId !== requesterId) {
      // Public visibility: only APPROVED reviews are visible to non-owners
      if (review.status !== 'APPROVED') {
        throw new NotFoundException('Review not found');
      }
    }
    return this.toResponse(review);
  }

  async findByFoodId(foodId: string) {
    const reviews = await this.prisma.review.findMany({
      where: { foodId, status: 'APPROVED' },
      orderBy: { createdAt: 'desc' },
    });
    return reviews.map((r) => this.toResponse(r));
  }

  async findMyReviews(userId: string) {
    const reviews = await this.prisma.review.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return reviews.map((r) => this.toResponse(r));
  }

  async findEligibleItems(authorization?: string) {
    const items = await this.fetchCompletedItems(authorization);
    const reviewed = await this.prisma.review.findMany({
      select: { orderItemId: true },
    });
    const reviewedIds = new Set(reviewed.map((r) => r.orderItemId));

    const foodIds = [...new Set(items.map((i) => i.foodId))];
    const foods = foodIds.length
      ? await this.prisma.food.findMany({
          where: { id: { in: foodIds } },
          select: { id: true, name: true },
        })
      : [];
    const foodMap = new Map(foods.map((f) => [f.id, f.name]));

    return items
      .filter((i) => !reviewedIds.has(i.orderItemId))
      .map((i) => ({
        orderId: i.orderId,
        orderItemId: i.orderItemId,
        foodId: i.foodId,
        foodName: foodMap.get(i.foodId) ?? null,
      }));
  }

  async getSummary(foodId: string) {
    const reviews = await this.prisma.review.findMany({
      where: { foodId, status: 'APPROVED' },
    });

    const totalReviews = reviews.length;
    const averageRating =
      totalReviews > 0
        ? reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews
        : 0;

    const ratingDistribution: Record<number, number> = {
      1: 0,
      2: 0,
      3: 0,
      4: 0,
      5: 0,
    };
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

  async update(id: string, userId: string, dto: UpdateReviewDto) {
    const review = await this.prisma.review.findUnique({ where: { id } });
    if (!review) throw new NotFoundException('Review not found');
    if (review.userId !== userId) {
      throw new ForbiddenException('You can only update your own reviews');
    }
    if (review.status === 'HIDDEN' || review.status === 'REJECTED') {
      throw new BadRequestException('Cannot update a moderated review');
    }

    const updated = await this.prisma.review.update({
      where: { id },
      data: {
        ...(dto.rating !== undefined && { rating: dto.rating }),
        ...(dto.comment !== undefined && { comment: dto.comment }),
      },
    });
    return this.toResponse(updated);
  }

  async delete(id: string, userId: string, userRole: string): Promise<void> {
    const review = await this.prisma.review.findUnique({ where: { id } });
    if (!review) throw new NotFoundException('Review not found');

    const isOwner = review.userId === userId;
    const isAdmin = userRole === 'ADMIN';
    if (!isOwner && !isAdmin) {
      throw new ForbiddenException('You can only delete your own reviews');
    }

    await this.prisma.review.delete({ where: { id } });
  }

  async moderate(
    id: string,
    moderatorId: string,
    moderatorName: string,
    dto: ModerateReviewDto,
  ) {
    const review = await this.prisma.review.findUnique({ where: { id } });
    if (!review) throw new NotFoundException('Review not found');

    const newStatus =
      dto.status ?? (dto.isHidden ? 'HIDDEN' : 'APPROVED');

    const updated = await this.prisma.review.update({
      where: { id },
      data: {
        status: newStatus as any,
        moderatedById: moderatorId,
        moderatedByName: moderatorName,
        moderationReason: dto.moderationReason,
        moderatedAt: new Date(),
      },
    });
    return this.toResponse(updated);
  }
}
