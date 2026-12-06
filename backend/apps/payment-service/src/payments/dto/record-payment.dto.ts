import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsNumber, IsString, Max, Min } from 'class-validator';
import { PaymentMethod } from '@prisma/client-payment';

export class RecordPaymentDto {
  @IsString()
  orderId: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(1000000)
  amount: number;

  @Transform(({ value }) => {
    const upper = String(value).toUpperCase();
    if (Object.values(PaymentMethod).includes(upper as PaymentMethod)) {
      return upper;
    }
    return value;
  })
  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  @IsBoolean()
  paid: boolean;
}