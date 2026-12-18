import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentStatus, PaymentMethod } from '@prisma/client-payment';

export class PaymentResponse {
  @ApiProperty()
  id: string;

  @ApiPropertyOptional()
  receipt?: string | null;

  @ApiProperty()
  orderId: string;

  @ApiPropertyOptional()
  orderNumber?: number;

  @ApiPropertyOptional()
  customerId?: string;

  @ApiProperty()
  amount: number;

  @ApiProperty()
  currency: string;

  @ApiProperty({ enum: PaymentMethod })
  method: PaymentMethod;

  @ApiProperty({ enum: PaymentStatus })
  status: PaymentStatus;

  @ApiProperty()
  paid: boolean;

  @ApiPropertyOptional()
  provider?: string;

  @ApiPropertyOptional()
  transactionId?: string;

  @ApiPropertyOptional()
  txRef?: string;

  @ApiPropertyOptional()
  checkoutUrl?: string;

  @ApiPropertyOptional()
  verifiedAt?: string;

  @ApiProperty()
  createdAt: string;

  @ApiProperty()
  updatedAt: string;
}

export class PaymentListResponse {
  @ApiProperty({ type: [PaymentResponse] })
  data: PaymentResponse[];

  @ApiProperty()
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}