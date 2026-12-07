import { IsString, IsOptional, IsEnum, IsBoolean, IsEmail } from 'class-validator';
import { Role } from '@app/contracts/roles.js';

export class UpdateUserDto {
  @IsString()
  @IsOptional()
  fullName?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsEnum(Role)
  @IsOptional()
  role?: Role;

  @IsEnum(Role)
  @IsOptional()
  globalRole?: Role;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
