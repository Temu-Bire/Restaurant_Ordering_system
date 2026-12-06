import { Injectable } from '@nestjs/common';

@Injectable()
export class PaymentServiceService {
  getHello(): string {
    return 'Payment Service is running';
  }

  healthCheck(): { status: string; service: string; timestamp: string } {
    return {
      status: 'ok',
      service: 'payment-service',
      timestamp: new Date().toISOString(),
    };
  }
}