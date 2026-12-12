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
import { Public } from '@app/common/auth/public.decorator.js';
import { PromotionsService } from './promotions.service.js';
import {
  CreatePromotionDto,
  UpdatePromotionDto,
  PromotionQueryDto,
  PromotionResponse,
} from './dto/promotion.dto.js';

@ApiTags('Promotions')
@ApiBearerAuth()
@Controller('promotions')
export class PromotionsController {
  constructor(private readonly promotionsService: PromotionsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a promotion' })
  @ApiResponse({ status: 201, type: PromotionResponse })
  @ApiResponse({ status: 400, description: 'Invalid dates or duplicate code' })
  async create(@Body() dto: CreatePromotionDto): Promise<PromotionResponse> {
    return this.promotionsService.create(dto);
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'List promotions' })
  @ApiResponse({ status: 200, description: 'Paginated list of promotions' })
  async findAll(@Query() query: PromotionQueryDto): Promise<{ data: PromotionResponse[]; meta: any }> {
    return this.promotionsService.findAll(query);
  }

  @Public()
  @Get('valid')
  @ApiOperation({ summary: 'Get valid promotions for an order' })
  @ApiResponse({ status: 200, type: [PromotionResponse] })
  async findValid(
    @Query('branchId') branchId: string,
    @Query('orderTotal') orderTotal: number,
    @Query('foodIds') foodIds: string,
  ): Promise<PromotionResponse[]> {
    const foodIdArray = foodIds ? foodIds.split(',') : [];
    return this.promotionsService.findValidPromotions(branchId || null, orderTotal, foodIdArray);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get promotion by ID' })
  @ApiResponse({ status: 200, type: PromotionResponse })
  @ApiResponse({ status: 404, description: 'Promotion not found' })
  async findById(@Param('id') id: string): Promise<PromotionResponse | null> {
    return this.promotionsService.findById(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update promotion' })
  @ApiResponse({ status: 200, type: PromotionResponse })
  @ApiResponse({ status: 404, description: 'Promotion not found' })
  async update(@Param('id') id: string, @Body() dto: UpdatePromotionDto): Promise<PromotionResponse> {
    return this.promotionsService.update(id, dto);
  }

  @Patch(':id/activate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Activate promotion' })
  @ApiResponse({ status: 200, type: PromotionResponse })
  @ApiResponse({ status: 404, description: 'Promotion not found' })
  async activate(@Param('id') id: string): Promise<PromotionResponse> {
    return this.promotionsService.activate(id);
  }

  @Patch(':id/deactivate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Deactivate promotion' })
  @ApiResponse({ status: 200, type: PromotionResponse })
  @ApiResponse({ status: 404, description: 'Promotion not found' })
  async deactivate(@Param('id') id: string): Promise<PromotionResponse> {
    return this.promotionsService.deactivate(id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete promotion (only if never used)' })
  @ApiResponse({ status: 204, description: 'Promotion deleted' })
  @ApiResponse({ status: 400, description: 'Cannot delete used promotion' })
  @ApiResponse({ status: 404, description: 'Promotion not found' })
  async delete(@Param('id') id: string): Promise<void> {
    return this.promotionsService.delete(id);
  }

  @Post('validate')
  @ApiOperation({ summary: 'Validate a promo code for an order' })
  @ApiResponse({ status: 200, type: PromotionResponse, nullable: true })
  async validate(
    @Body('code') code: string,
    @Body('branchId') branchId: string,
    @Body('orderTotal') orderTotal: number,
    @Body('foodIds') foodIds: string[],
  ): Promise<PromotionResponse | null> {
    return this.promotionsService.validatePromotion(code, branchId || null, orderTotal, foodIds);
  }
}