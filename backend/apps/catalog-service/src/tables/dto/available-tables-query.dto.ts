import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, Max, Min } from 'class-validator';

export class AvailableTablesQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  partySize: number;

  @IsOptional()
  @IsDateString()
  at?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(15)
  @Max(360)
  durationMinutes?: number;
}
