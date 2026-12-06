import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, MaxLength, IsEnum } from 'class-validator';

export enum TimeClockType {
  CLOCK_IN = 'CLOCK_IN',
  CLOCK_OUT = 'CLOCK_OUT',
}

export enum AttendanceStatus {
  PRESENT = 'PRESENT',
  LATE = 'LATE',
  ABSENT = 'ABSENT',
  ON_LEAVE = 'ON_LEAVE',
}

export class ClockInDto {
  @ApiPropertyOptional({ example: 'shift-123' })
  @IsOptional()
  @IsString()
  shiftId?: string;

  @ApiPropertyOptional({ example: 'Started on time' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class ClockOutDto {
  @ApiPropertyOptional({ example: 'Completed shift' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class AttendanceQueryDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  page?: number = 1;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  limit?: number = 20;

  @ApiPropertyOptional({ example: 'employee-123' })
  @IsOptional()
  @IsString()
  employeeId?: string;

  @ApiPropertyOptional({ example: 'branch-123' })
  @IsOptional()
  @IsString()
  branchId?: string;

  @ApiPropertyOptional({ example: '2024-01-15', description: 'Start date (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ example: '2024-01-31', description: 'End date (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ enum: ['PRESENT', 'LATE', 'ABSENT', 'ON_LEAVE'] })
  @IsOptional()
  @IsEnum(AttendanceStatus)
  status?: AttendanceStatus;

  @ApiPropertyOptional({ enum: ['CLOCK_IN', 'CLOCK_OUT'] })
  @IsOptional()
  @IsEnum(TimeClockType)
  type?: TimeClockType;
}

export class TimeClockEntryResponse {
  @ApiProperty()
  id: string;

  @ApiProperty()
  employeeId: string;

  @ApiProperty()
  branchId: string;

  @ApiProperty()
  shiftId: string | null;

  @ApiProperty({ enum: TimeClockType })
  type: TimeClockType;

  @ApiProperty()
  clockedAt: string;

  @ApiProperty({ enum: AttendanceStatus })
  status: AttendanceStatus;

  @ApiProperty()
  notes: string | null;

  @ApiProperty()
  createdAt: string;

  @ApiPropertyOptional()
  employee?: {
    id: string;
    employeeCode: string;
    position: string;
  };

  @ApiPropertyOptional()
  shift?: {
    id: string;
    name: string;
    startTime: string;
    endTime: string;
  };
}