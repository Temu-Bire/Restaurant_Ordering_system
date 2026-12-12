import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@app/common/auth/current-user.decorator.js';
import { Public } from '@app/common/auth/public.decorator.js';
import { Roles } from '@app/common/auth/roles.decorator.js';
import { Role } from '@app/contracts/roles.js';
import type { JwtPayload } from '@app/contracts/roles.js';
import { ReviewsService } from './reviews.service.js';
import {
  CreateReviewDto,
  ModerateReviewDto,
  UpdateReviewDto,
} from './dto/review.dto.js';

@ApiTags('Reviews')
@ApiBearerAuth()
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Roles(Role.CUSTOMER)
  @Post()
  async create(
    @Body() dto: CreateReviewDto,
    @CurrentUser() user: JwtPayload,
    @Headers('authorization') authorization?: string,
  ) {
    return this.reviewsService.create(dto, user.sub, user.email, authorization);
  }

  @Roles(Role.ADMIN)
  @Get()
  async findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('foodId') foodId?: string,
    @Query('orderId') orderId?: string,
    @Query('userId') userId?: string,
    @Query('status') status?: string,
    @Query('rating') rating?: string,
  ) {
    return this.reviewsService.findAll({
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      foodId,
      orderId,
      userId,
      status,
      rating: rating ? parseInt(rating, 10) : undefined,
    });
  }

  @Public()
  @Get('food/:foodId')
  async findByFood(@Param('foodId', ParseUUIDPipe) foodId: string) {
    return this.reviewsService.findByFoodId(foodId);
  }

  @Public()
  @Get('summary/:foodId')
  async getSummary(@Param('foodId', ParseUUIDPipe) foodId: string) {
    return this.reviewsService.getSummary(foodId);
  }

  @Roles(Role.CUSTOMER)
  @Get('eligible-items')
  async findEligibleItems(@Headers('authorization') authorization?: string) {
    return this.reviewsService.findEligibleItems(authorization);
  }

  @Roles(Role.CUSTOMER)
  @Get('my')
  async findMy(@CurrentUser() user: JwtPayload) {
    return this.reviewsService.findMyReviews(user.sub);
  }

  @Get(':id')
  async findById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.reviewsService.findById(
      id,
      user?.sub,
      user?.globalRole === Role.ADMIN,
    );
  }

  @Patch(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateReviewDto,
  ) {
    return this.reviewsService.update(id, user.sub, dto);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  async delete(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<void> {
    return this.reviewsService.delete(id, user.sub, user.globalRole);
  }

  @Roles(Role.ADMIN)
  @Patch(':id/moderate')
  async moderate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: ModerateReviewDto,
  ) {
    return this.reviewsService.moderate(id, user.sub, user.email, dto);
  }
}
