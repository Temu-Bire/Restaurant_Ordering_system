import { IsString, IsOptional, IsInt, Min, IsEnum, IsBooleanString } from 'class-validator';
import { Type } from 'class-transformer';
import { Role } from '@app/contracts/roles.js';

export class UserQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(Role)
  globalRole?: Role;

  @IsOptional()
  @IsBooleanString()
  isActive?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;
}