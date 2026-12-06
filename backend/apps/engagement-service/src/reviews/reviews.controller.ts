import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Query,
  Body,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ReviewsService } from './reviews.service.js';
import {
  CreateReviewDto,
  UpdateReviewDto,
  ModerateReviewDto,
  ReviewQueryDto,
  ReviewResponse,
  ReviewSummaryResponse,
} from './dto/review.dto.js';

@ApiTags('Reviews')
@ApiBearerAuth()
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a review' })
  @ApiResponse({ status: 201, type: ReviewResponse })
  @ApiResponse({ status: 400, description: 'Already reviewed this item' })
  async create(@Body() dto: CreateReviewDto): Promise<ReviewResponse> {
    return this.reviewsService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List reviews (admin)' })
  @ApiResponse({ status: 200, description: 'Paginated list of reviews' })
  async findAll(@Query() query: ReviewQueryDto): Promise<{ data: ReviewResponse[]; meta: any }> {
    return this.reviewsService.findAll(query);
  }

  @Get('food/:foodId')
  @ApiOperation({ summary: 'Get reviews for a food item' })
  @ApiResponse({ status: 200, type: [ReviewResponse] })
  async findByFood(@Param('foodId') foodId: string, @Query('status') status?: string): Promise<ReviewResponse[]> {
    return this.reviewsService.findByFoodId(foodId, status);
  }

  @Get('summary/:foodId')
  @ApiOperation({ summary: 'Get review summary for a food item' })
  @ApiResponse({ status: 200, type: ReviewSummaryResponse })
  async getSummary(@Param('foodId') foodId: string): Promise<ReviewSummaryResponse> {
    return this.reviewsService.getSummary(foodId);
  }

  @Get('eligible')
  @ApiOperation({ summary: 'Get eligible order items for review' })
  @ApiResponse({ status: 200, description: 'List of eligible items' })
  async findEligible(@Query('userId') userId: string): Promise<any[]> {
    return this.reviewsService.findEligibleItems(userId);
  }

  @Get('my')
  @ApiOperation({ summary: 'Get current user reviews' })
  @ApiResponse({ status: 200, type: [ReviewResponse] })
  async findMy(@Query('userId') userId: string): Promise<ReviewResponse[]> {
    return this.reviewsService.findMyReviews(userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get review by ID' })
  @ApiResponse({ status: 200, type: ReviewResponse })
  @ApiResponse({ status: 404, description: 'Review not found' })
  async findById(@Param('id') id: string): Promise<ReviewResponse | null> {
    return this.reviewsService.findById(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update own review' })
  @ApiResponse({ status: 200, type: ReviewResponse })
  @ApiResponse({ status: 403, description: 'Not owner' })
  @ApiResponse({ status: 404, description: 'Review not found' })
  async update(
    @Param('id') id: string,
    @Query('userId') userId: string,
    @Body() dto: UpdateReviewDto,
  ): Promise<ReviewResponse> {
    return this.reviewsService.update(id, userId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete review' })
  @ApiResponse({ status: 204, description: 'Review deleted' })
  @ApiResponse({ status: 403, description: 'Not owner or admin' })
  @ApiResponse({ status: 404, description: 'Review not found' })
  async delete(
    @Param('id') id: string,
    @Query('userId') userId: string,
    @Query('userRole') userRole: string,
  ): Promise<void> {
    return this.reviewsService.delete(id, userId, userRole);
  }

  @Patch(':id/moderate')
  @ApiOperation({ summary: 'Moderate review (admin)' })
  @ApiResponse({ status: 200, type: ReviewResponse })
  @ApiResponse({ status: 404, description: 'Review not found' })
  async moderate(
    @Param('id') id: string,
    @Query('moderatorId') moderatorId: string,
    @Query('moderatorName') moderatorName: string,
    @Body() dto: ModerateReviewDto,
  ): Promise<ReviewResponse> {
    return this.reviewsService.moderate(id, moderatorId, moderatorName, dto);
  }
}