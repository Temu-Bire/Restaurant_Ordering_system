import { Controller, Get } from '@nestjs/common';
import { Public } from '@app/common/auth/public.decorator.js';
import { ApiTags } from '@nestjs/swagger';
import { PaymentServiceService } from './payment-service.service.js';

@ApiTags('health')
@Controller()
export class PaymentServiceController {
  constructor(private readonly paymentServiceService: PaymentServiceService) {}

  @Public()
  @Get()
  getHello(): string {
    return this.paymentServiceService.getHello();
  }

  @Public()
  @Get('health')
  healthCheck(): { status: string; service: string; timestamp: string } {
    return this.paymentServiceService.healthCheck();
  }
}