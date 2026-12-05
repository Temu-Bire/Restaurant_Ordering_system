import { IsString, IsOptional, IsEnum, IsBoolean } from 'class-validator';
import { Role } from '@app/contracts/roles.js';

export class UpdateUserDto {
  @IsString()
  @IsOptional()
  fullName?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsEnum(Role)
  @IsOptional()
  globalRole?: Role;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}