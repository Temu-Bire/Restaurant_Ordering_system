import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Role, JwtPayload } from '@app/contracts/roles.js';
import { Role as RoleEnum } from '@app/contracts/roles.js';
import { Public } from '@app/common/auth/public.decorator.js';
import { Roles } from '@app/common/auth/roles.decorator.js';
import { BranchRole } from '@app/common/auth/roles.decorator.js';
import { CurrentUser } from '@app/common/auth/current-user.decorator.js';
import { BranchesService } from './branches.service.js';
import { CreateBranchDto } from './dto/create-branch.dto.js';
import { UpdateBranchDto } from './dto/update-branch.dto.js';

@ApiTags('branches')
@Controller('branches')
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Public()
  @Get()
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('isActive') isActive?: string,
  ) {
    return this.branches.findAll(
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 20,
      isActive === 'true' ? true : isActive === 'false' ? false : undefined,
    );
  }

  @Public()
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.branches.findOne(id);
  }

  @ApiBearerAuth()
  @Roles(RoleEnum.SUPER_ADMIN, RoleEnum.HQ_MANAGER)
  @Post()
  create(@Body() dto: CreateBranchDto, @CurrentUser() user: JwtPayload) {
    return this.branches.create(dto, user.sub);
  }

  @ApiBearerAuth()
  @BranchRole({
    roles: [RoleEnum.SUPER_ADMIN, RoleEnum.HQ_MANAGER, RoleEnum.BRANCH_MANAGER],
    branchIdParam: 'id',
  })
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBranchDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.branches.update(id, dto, user.sub);
  }

  @ApiBearerAuth()
  @BranchRole({
    roles: [RoleEnum.SUPER_ADMIN, RoleEnum.HQ_MANAGER, RoleEnum.BRANCH_MANAGER],
    branchIdParam: 'id',
  })
  @Patch(':id/activate')
  activate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload) {
    return this.branches.activate(id, user.sub);
  }

  @ApiBearerAuth()
  @BranchRole({
    roles: [RoleEnum.SUPER_ADMIN, RoleEnum.HQ_MANAGER, RoleEnum.BRANCH_MANAGER],
    branchIdParam: 'id',
  })
  @Patch(':id/deactivate')
  deactivate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload) {
    return this.branches.deactivate(id, user.sub);
  }
}