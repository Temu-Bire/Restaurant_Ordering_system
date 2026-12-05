import { IsEmail, IsString, MinLength, IsOptional, IsEnum } from 'class-validator';
import { Role } from '@app/contracts/roles.js';

export class CreateUserDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsString()
  fullName: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsEnum(Role)
  @IsOptional()
  globalRole?: Role;

  @IsString()
  @IsOptional()
  branchId?: string;

  @IsEnum(Role)
  @IsOptional()
  branchRole?: Role;
}