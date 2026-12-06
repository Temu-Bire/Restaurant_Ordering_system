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
  UploadedFile,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiBody, ApiTags } from '@nestjs/swagger';
import type { Role, JwtPayload } from '@app/contracts/roles.js';
import { Role as RoleEnum } from '@app/contracts/roles.js';
import 'multer';
import { Public } from '@app/common/auth/public.decorator.js';
import { Roles } from '@app/common/auth/roles.decorator.js';
import { BranchRole } from '@app/common/auth/roles.decorator.js';
import { CurrentUser } from '@app/common/auth/current-user.decorator.js';
import { MenuService } from './menu.service.js';
import { CreateMenuItemDto } from './dto/create-menu-item.dto.js';
import { UpdateMenuItemDto } from './dto/update-menu-item.dto.js';
import { UpdateManualAvailabilityDto } from './dto/update-availability.dto.js';
import { UpdateBranchFoodOverrideDto } from './dto/branch-food-override.dto.js';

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
    @Query('branchId') branchId?: string,
    @Query('isAvailable') isAvailable?: string,
    @Query('search') search?: string,
  ) {
    return this.menu.findAll({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
      categoryId,
      branchId,
      isAvailable: isAvailable === 'true' ? true : isAvailable === 'false' ? false : undefined,
      search,
    });
  }

  @Public()
  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.menu.findOne(id, branchId);
  }

  @ApiBearerAuth()
  @Roles(RoleEnum.SUPER_ADMIN, RoleEnum.HQ_MANAGER)
  @Post()
  create(
    @Body() dto: CreateMenuItemDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.menu.create(dto, user.sub);
  }

  @ApiBearerAuth()
  @Roles(RoleEnum.SUPER_ADMIN, RoleEnum.HQ_MANAGER)
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMenuItemDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.menu.update(id, dto, user.sub);
  }

  @ApiBearerAuth()
  @Roles(RoleEnum.SUPER_ADMIN, RoleEnum.HQ_MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload) {
    return this.menu.remove(id, user.sub);
  }

  @ApiBearerAuth()
  @BranchRole({
    roles: [RoleEnum.SUPER_ADMIN, RoleEnum.HQ_MANAGER, RoleEnum.BRANCH_MANAGER],
    branchIdParam: 'branchId',
  })
  @Patch(':id/manual-availability')
  setManualAvailability(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('branchId') branchId: string,
    @Body() dto: UpdateManualAvailabilityDto,
    @CurrentUser() user: JwtPayload,
  ) {
    if (!branchId) throw new BadRequestException('branchId is required');
    return this.menu.setManualAvailability(id, branchId, dto, user.sub);
  }

  @ApiBearerAuth()
  @BranchRole({
    roles: [RoleEnum.SUPER_ADMIN, RoleEnum.HQ_MANAGER, RoleEnum.BRANCH_MANAGER],
    branchIdParam: 'branchId',
  })
  @Patch(':id/branch-override')
  setBranchOverride(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('branchId') branchId: string,
    @Body() dto: UpdateBranchFoodOverrideDto,
    @CurrentUser() user: JwtPayload,
  ) {
    if (!branchId) throw new BadRequestException('branchId is required');
    return this.menu.setBranchOverride(id, branchId, dto, user.sub);
  }

  @ApiBearerAuth()
  @Roles(RoleEnum.SUPER_ADMIN, RoleEnum.HQ_MANAGER)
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