import { Controller, Get } from '@nestjs/common';
import { Public } from '@app/common/auth/public.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return {
        status: 'ok',
        service: 'reporting-service',
        timestamp: new Date().toISOString(),
        database: 'connected',
      };
    } catch (err: unknown) {
      return {
        status: 'error',
        service: 'reporting-service',
        timestamp: new Date().toISOString(),
        database: 'disconnected',
        error: err instanceof Error ? err.message : 'Unknown error',
      };
    }
  }
}
