import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class AssignTableDto {
  @IsUUID()
  tableId: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  tableLabel?: string;
}
