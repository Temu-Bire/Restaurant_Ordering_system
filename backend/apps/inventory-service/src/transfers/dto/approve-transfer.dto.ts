import { IsString, MaxLength, IsOptional } from 'class-validator';

export class ApproveTransferDto {
  @IsString()
  @MaxLength(200)
  reason: string;

  @IsOptional()
  approvedById?: string;

  @IsOptional()
  approvedByName?: string;
}
﻿
