import { Controller, Get } from '@nestjs/common';
import { HealthCheckService, TypeOrmHealthIndicator } from '@nestjs/terminus';

/**
 * Health Check Controller.
 * Provides /health endpoint for service health monitoring.
 */
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: TypeOrmHealthIndicator,
  ) {}

  @Get()
  check() {
    return this.health.check([
      async () => this.db.pingCheck('database', { timeout: 1000 }),
    ]);
  }
}