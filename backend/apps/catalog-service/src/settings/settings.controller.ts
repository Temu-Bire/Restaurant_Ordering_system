import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Role, JwtPayload } from '@app/contracts/roles.js';
import { Role as RoleEnum } from '@app/contracts/roles.js';
import { Public } from '@app/common/auth/public.decorator.js';
import { Roles } from '@app/common/auth/roles.decorator.js';
import { BranchRole } from '@app/common/auth/roles.decorator.js';
import { CurrentUser } from '@app/common/auth/current-user.decorator.js';
import { SettingsService } from './settings.service.js';
import { UpdateSettingsDto } from './dto/update-settings.dto.js';
import { UpdateBranchSettingsDto } from './dto/branch-settings.dto.js';

@ApiTags('settings')
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Public()
  @Get()
  get(@CurrentUser() user: JwtPayload) {
    return this.settings.get(user?.sub ?? 'system');
  }

  @ApiBearerAuth()
  @Roles(RoleEnum.SUPER_ADMIN, RoleEnum.HQ_MANAGER)
  @Patch()
  update(@Body() dto: UpdateSettingsDto, @CurrentUser() user: JwtPayload) {
    return this.settings.update(dto, user.sub);
  }

  @Public()
  @Get('branch/:branchId')
  getBranch(@Param('branchId', ParseUUIDPipe) branchId: string) {
    return this.settings.getBranchSettings(branchId);
  }

  @ApiBearerAuth()
  @BranchRole({
    roles: [RoleEnum.SUPER_ADMIN, RoleEnum.HQ_MANAGER, RoleEnum.BRANCH_MANAGER],
    branchIdParam: 'branchId',
  })
  @Patch('branch/:branchId')
  updateBranch(
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body() dto: UpdateBranchSettingsDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.settings.updateBranchSettings(branchId, dto, user.sub);
  }
}