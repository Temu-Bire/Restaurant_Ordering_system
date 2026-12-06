import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { StationType } from '@prisma/client-kitchen';

export class CreateStationDto {
  @ApiProperty({ example: 'Grill Station 1' })
  @IsString()
  name: string;

  @ApiProperty({ enum: StationType, default: StationType.GENERAL, required: false })
  @IsOptional()
  @IsEnum(StationType)
  type?: StationType = StationType.GENERAL;

  @ApiProperty({ example: 0, required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  displayOrder?: number = 0;
}

export class UpdateStationDto {
  @ApiProperty({ example: 'Grill Station 1', required: false })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ enum: StationType, required: false })
  @IsOptional()
  @IsEnum(StationType)
  type?: StationType;

  @ApiProperty({ example: 1, required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  displayOrder?: number;

  @ApiProperty({ example: true, required: false })
  @IsOptional()
  isActive?: boolean;
}