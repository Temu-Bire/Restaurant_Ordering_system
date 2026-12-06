import { Controller, Get } from '@nestjs/common';
import { Public } from '@app/common/auth/public.decorator.js';
import { ApiTags } from '@nestjs/swagger';
import { WorkforceServiceService } from './workforce-service.service.js';

@ApiTags('health')
@Controller()
export class WorkforceServiceController {
  constructor(private readonly workforceService: WorkforceServiceService) {}

  @Public()
  @Get()
  getHello(): string {
    return this.workforceService.getHello();
  }

  @Public()
  @Get('health')
  healthCheck(): { status: string; service: string; timestamp: string } {
    return this.workforceService.healthCheck();
  }
}