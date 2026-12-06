import { Injectable } from '@nestjs/common';

@Injectable()
export class WorkforceServiceService {
  getHello(): string {
    return 'Workforce Service is running';
  }

  healthCheck(): { status: string; service: string; timestamp: string } {
    return {
      status: 'ok',
      service: 'workforce-service',
      timestamp: new Date().toISOString(),
    };
  }
}