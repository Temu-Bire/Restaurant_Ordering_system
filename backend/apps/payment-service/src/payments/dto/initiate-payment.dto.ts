import { IsOptional, IsString } from 'class-validator';

export class InitiatePaymentDto {
  @IsOptional()
  @IsString()
  provider?: string; // e.g., "Chapa"
}