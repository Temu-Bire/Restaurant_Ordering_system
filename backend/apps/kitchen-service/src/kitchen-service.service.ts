import { Injectable } from '@nestjs/common';

@Injectable()
export class KitchenServiceService {
  getHello(): string {
    return 'Kitchen Service is running';
  }

  healthCheck(): { status: string; service: string; timestamp: string } {
    return {
      status: 'ok',
      service: 'kitchen-service',
      timestamp: new Date().toISOString(),
    };
  }
}