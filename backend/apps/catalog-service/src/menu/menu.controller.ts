import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiBody, ApiTags } from '@nestjs/swagger';
import type { JwtPayload } from '@app/contracts/roles.js';
import { Role as RoleEnum } from '@app/contracts/roles.js';
import 'multer';
import { Public } from '@app/common/auth/public.decorator.js';
import { Roles } from '@app/common/auth/roles.decorator.js';
import { CurrentUser } from '@app/common/auth/current-user.decorator.js';
import { MenuService } from './menu.service.js';
import {
  CreateMenuItemDto,
  ReserveQuantityDto,
} from './dto/create-menu-item.dto.js';
import { DeductStockDto, RestoreStockDto } from './dto/deduct-stock.dto.js';
import { UpdateMenuItemDto } from './dto/update-menu-item.dto.js';
import { UpdateManualAvailabilityDto } from './dto/update-availability.dto.js';

/**
 * Stock deduction/restoration are internal service-to-service operations
 * invoked by Order Service at order confirmation and cancellation. Callers
 * must present the shared internal service token; they are not exposed to
 * end users through the gateway.
 */
function assertInternalService(token?: string) {
  const expected = process.env.INTERNAL_API_TOKEN;
  if (!expected || token !== expected) {
    throw new ForbiddenException('Stock operations are managed through order service');
  }
}

@ApiTags('menu')
@Controller('menu')
export class MenuController {
  constructor(private readonly menu: MenuService) {}

  @Public()
  @Get()
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('categoryId') categoryId?: string,
    @Query('isAvailable') isAvailable?: string,
    @Query('search') search?: string,
  ) {
    return this.menu.findAll({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
      categoryId,
      isAvailable: isAvailable === 'true' ? true : isAvailable === 'false' ? false : undefined,
      search,
    });
  }

  @Public()
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.menu.findOne(id);
  }

  @ApiBearerAuth()
  @Roles(RoleEnum.ADMIN)
  @Post()
  create(
    @Body() dto: CreateMenuItemDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.menu.create(dto, user.sub);
  }

  @ApiBearerAuth()
  @Roles(RoleEnum.ADMIN)
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMenuItemDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.menu.update(id, dto, user.sub);
  }

  @ApiBearerAuth()
  @Roles(RoleEnum.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload) {
    return this.menu.remove(id, user.sub);
  }

  @ApiBearerAuth()
  @Roles(RoleEnum.CHEF)
  @Patch(':id/manual-availability')
  setManualAvailability(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateManualAvailabilityDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.menu.setManualAvailability(id, dto, user.sub);
  }

  @ApiBearerAuth()
  @Roles(RoleEnum.ADMIN, RoleEnum.WAITER, RoleEnum.CHEF)
  @Post(':id/reserve')
  reserve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReserveQuantityDto,
  ) {
    return this.menu.reserve(id, dto.quantity);
  }

  @ApiBearerAuth()
  @Roles(RoleEnum.ADMIN, RoleEnum.WAITER, RoleEnum.CHEF)
  @Post(':id/release')
  release(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReserveQuantityDto,
  ) {
    return this.menu.release(id, dto.quantity);
  }

  @Public()
  @Patch(':id/deduct-stock')
  deductStock(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeductStockDto,
    @Headers('x-internal-token') token?: string,
  ) {
    assertInternalService(token);
    return this.menu.deductStock(id, dto.quantity, dto.orderId, dto.reason);
  }

  @Public()
  @Patch(':id/restore-stock')
  restoreStock(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RestoreStockDto,
    @Headers('x-internal-token') token?: string,
  ) {
    assertInternalService(token);
    return this.menu.restoreStock(id, dto.quantity, dto.orderId, dto.reason);
  }

  @ApiBearerAuth()
  @Roles(RoleEnum.ADMIN)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['image'],
      properties: { image: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(FileInterceptor('image'))
  @Post(':id/image')
  uploadImage(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: JwtPayload,
  ) {
    if (!file) {
      throw new BadRequestException('Attach an image in the "image" field');
    }
    return this.menu.uploadImage(id, file, user.sub);
  }
}
