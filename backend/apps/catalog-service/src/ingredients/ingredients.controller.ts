import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role as RoleEnum, type JwtPayload } from '@app/contracts/roles.js';
import { Public } from '@app/common/auth/public.decorator.js';
import { Roles } from '@app/common/auth/roles.decorator.js';
import { CurrentUser } from '@app/common/auth/current-user.decorator.js';
import { IngredientsService } from './ingredients.service.js';
import {
  AdjustStockDto,
  CountStockDto,
  CreateIngredientDto,
  ReceiveStockDto,
  UpdateIngredientDto,
  WasteStockDto,
} from './dto/ingredient.dto.js';

@ApiTags('inventory')
@ApiBearerAuth()
@Controller('inventory')
export class IngredientsController {
  constructor(private readonly ingredients: IngredientsService) {}

  @Roles(RoleEnum.ADMIN, RoleEnum.CHEF)
  @Get()
  findAll(
    @Query('search') search?: string,
    @Query('stockStatus') stockStatus?: string,
    @Query('status') status?: string,
  ) {
    return this.ingredients.findAll({ search, stockStatus, status });
  }

  @Roles(RoleEnum.ADMIN, RoleEnum.CHEF)
  @Get('low-stock')
  findLowStock() {
    return this.ingredients.findLowStock();
  }

  @Roles(RoleEnum.ADMIN, RoleEnum.CHEF)
  @Get('movements')
  listMovements(
    @Query('ingredientId') ingredientId?: string,
    @Query('type') type?: string,
    @Query('limit') limit?: string,
  ) {
    return this.ingredients.listMovements({
      ingredientId,
      type,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Roles(RoleEnum.ADMIN, RoleEnum.CHEF)
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.ingredients.findOne(id);
  }

  @Roles(RoleEnum.ADMIN)
  @Post()
  create(@Body() dto: CreateIngredientDto, @CurrentUser() user: JwtPayload) {
    return this.ingredients.create(dto, user.sub, user.email);
  }

  @Roles(RoleEnum.ADMIN)
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateIngredientDto,
  ) {
    return this.ingredients.update(id, dto);
  }

  @Roles(RoleEnum.ADMIN)
  @Patch(':id/status')
  toggleStatus(@Param('id', ParseUUIDPipe) id: string) {
    return this.ingredients.toggleStatus(id);
  }

  @Roles(RoleEnum.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.ingredients.remove(id);
  }

  @Roles(RoleEnum.ADMIN, RoleEnum.CHEF)
  @Post(':id/receive')
  receive(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReceiveStockDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.ingredients.receive(id, dto, user.sub, user.email);
  }

  @Roles(RoleEnum.ADMIN, RoleEnum.CHEF)
  @Post(':id/waste')
  waste(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WasteStockDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.ingredients.waste(id, dto, user.sub, user.email);
  }

  @Roles(RoleEnum.ADMIN, RoleEnum.CHEF)
  @Post(':id/count')
  count(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CountStockDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.ingredients.count(id, dto, user.sub, user.email);
  }

  @Roles(RoleEnum.ADMIN, RoleEnum.CHEF)
  @Post(':id/adjust')
  adjust(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdjustStockDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.ingredients.adjust(id, dto, user.sub, user.email);
  }
}
