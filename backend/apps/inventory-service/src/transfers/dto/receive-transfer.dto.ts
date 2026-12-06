import { IsString, MaxLength, IsOptional } from 'class-validator';

export class ReceiveTransferDto {
  @IsString()
  @MaxLength(200)
  reason: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;

  @IsOptional()
  receivedById?: string;

  @IsOptional()
  receivedByName?: string;
}
﻿
