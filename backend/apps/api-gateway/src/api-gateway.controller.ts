import { Controller, Get } from '@nestjs/common';
import { ApiGatewayService } from './api-gateway.service.js';
import { loadGatewayConfig } from './proxy/gateway-config.js';
import { probeUpstreams, type UpstreamHealth } from './proxy/health-check.js';

@Controller()
export class ApiGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @Get()
  getHello(): string {
    return this.apiGatewayService.getHello();
  }

  @Get('health')
  async getHealth(): Promise<{
    status: string;
    timestamp: string;
    services: UpstreamHealth;
  }> {
    const services = await probeUpstreams(loadGatewayConfig().services);
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      services,
    };
  }
}
