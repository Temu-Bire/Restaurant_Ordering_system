import { IsEnum, IsOptional, IsString } from 'class-validator';

export enum PaymentVerificationOutcome {
  SUCCESS = 'SUCCESS',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
  PENDING = 'PENDING',
}

export class VerifyPaymentDto {
  /**
   * Optional client hint. It is ignored for success unless the server has an
   * explicit signed/provider result or the sandbox is enabled; the server
   * always asks the payment provider before marking a payment paid.
   */
  @IsOptional()
  @IsEnum(PaymentVerificationOutcome)
  outcome?: PaymentVerificationOutcome;

  @IsOptional()
  @IsString()
  transactionRef?: string;
}
