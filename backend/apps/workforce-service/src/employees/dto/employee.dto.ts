import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateEmployeeDto {
  @ApiProperty({ example: 'user-123' })
  @IsString()
  userId: string;

  @ApiProperty({ example: 'EMP-001' })
  @IsString()
  @MinLength(3)
  @MaxLength(20)
  employeeCode: string;

  @ApiProperty({ example: 'branch-123' })
  @IsString()
  branchId: string;

  @ApiProperty({ example: 'Cashier' })
  @IsString()
  @MaxLength(100)
  position: string;

  @ApiProperty({ example: '2024-01-15' })
  @IsDateString()
  hireDate: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  isActive?: boolean = true;
}

export class UpdateEmployeeDto {
  @ApiPropertyOptional({ example: 'EMP-001' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(20)
  employeeCode?: string;

  @ApiPropertyOptional({ example: 'branch-123' })
  @IsOptional()
  @IsString()
  branchId?: string;

  @ApiPropertyOptional({ example: 'Senior Cashier' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  position?: string;

  @ApiPropertyOptional({ example: '2024-01-15' })
  @IsOptional()
  @IsDateString()
  hireDate?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  isActive?: boolean;
}

export class EmployeeQueryDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  page?: number = 1;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  limit?: number = 20;

  @ApiPropertyOptional({ example: 'branch-123' })
  @IsOptional()
  @IsString()
  branchId?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({ example: 'cashier' })
  @IsOptional()
  @IsString()
  search?: string;
}