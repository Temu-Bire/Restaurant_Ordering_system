import { Controller, Get } from '@nestjs/common';
import { Public } from '@app/common/auth/public.decorator.js';
import { ApiTags } from '@nestjs/swagger';
import { KitchenServiceService } from './kitchen-service.service.js';

@ApiTags('health')
@Controller()
export class KitchenServiceController {
  constructor(private readonly kitchenService: KitchenServiceService) {}

  @Public()
  @Get()
  getHello(): string {
    return this.kitchenService.getHello();
  }

  @Public()
  @Get('health')
  healthCheck(): { status: string; service: string; timestamp: string } {
    return this.kitchenService.healthCheck();
  }
}