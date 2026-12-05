import { Controller, Get } from '@nestjs/common';
import { WorkforceServiceService } from './workforce-service.service.js';

@Controller()
export class WorkforceServiceController {
  constructor(private readonly workforceServiceService: WorkforceServiceService) {}

  @Get()
  getHello(): string {
    return this.workforceServiceService.getHello();
  }
}
