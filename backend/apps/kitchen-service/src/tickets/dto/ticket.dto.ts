import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsInt, IsOptional, IsString, ValidateNested } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { TicketItemStatus } from '@prisma/client-kitchen';

export class TicketItemModifierDto {
  @ApiProperty({ example: 'No onions' })
  @IsString()
  name: string;

  @ApiProperty({ example: 'Extra cheese', required: false })
  @IsOptional()
  @IsString()
  value?: string;
}

export class CreateTicketItemDto {
  @ApiProperty({ example: 'food-123' })
  @IsString()
  foodId: string;

  @ApiProperty({ example: 'Margherita Pizza' })
  @IsString()
  foodName: string;

  @ApiProperty({ example: 2 })
  @Type(() => Number)
  @IsInt()
  quantity: number;

  @ApiProperty({ example: '15.50' })
  @IsString()
  unitPrice: string;

  @ApiProperty({ enum: TicketItemStatus, default: TicketItemStatus.PENDING, required: false })
  @IsOptional()
  status?: TicketItemStatus = TicketItemStatus.PENDING;

  @ApiProperty({ required: false, type: [TicketItemModifierDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TicketItemModifierDto)
  modifiers?: TicketItemModifierDto[];

  @ApiProperty({ example: 'Station 1', required: false })
  @IsOptional()
  @IsString()
  stationId?: string;
}

export class UpdateTicketItemDto {
  @ApiProperty({ enum: TicketItemStatus, required: false })
  @IsOptional()
  status?: TicketItemStatus;

  @ApiProperty({ required: false, type: [TicketItemModifierDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TicketItemModifierDto)
  modifiers?: TicketItemModifierDto[];

  @ApiProperty({ example: 'Station 1', required: false })
  @IsOptional()
  @IsString()
  stationId?: string;

  @ApiProperty({ example: 'Well done', required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateTicketDto {
  @ApiProperty({ example: 'order-123' })
  @IsString()
  orderId: string;

  @ApiProperty({ example: 1001 })
  @Type(() => Number)
  @IsInt()
  orderNumber: number;

  @ApiProperty({ example: 'table-123', required: false })
  @IsOptional()
  @IsString()
  tableId?: string;

  @ApiProperty({ example: 5, required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  tableNumber?: number;

  @ApiProperty({ type: [CreateTicketItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTicketItemDto)
  items: CreateTicketItemDto[];

  @ApiProperty({ example: 0, required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  priority?: number = 0;

  @ApiProperty({ example: 'No nuts', required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateTicketDto {
  @ApiProperty({ enum: ['PENDING', 'IN_PROGRESS', 'READY', 'SERVED', 'CANCELLED'], required: false })
  @IsOptional()
  status?: 'PENDING' | 'IN_PROGRESS' | 'READY' | 'SERVED' | 'CANCELLED';

  @ApiProperty({ example: 1, required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  priority?: number;

  @ApiProperty({ example: 'Urgent', required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}