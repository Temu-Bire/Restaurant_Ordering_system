import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client-notification';

function resolveSchema(): string {
  try {
    return (
      new URL(process.env.DATABASE_URL ?? '').searchParams.get('schema') ??
      'notification'
    );
  } catch {
    return 'notification';
  }
}

function describeDatabaseUrl(url?: string): string {
  try {
    const parsed = new URL(url ?? '');
    return `${parsed.hostname}:${parsed.port || '5432'}`;
  } catch {
    return 'DATABASE_URL';
  }
}

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      adapter: new PrismaPg(
        { connectionString: process.env.DATABASE_URL },
        { schema: resolveSchema() },
      ),
    });
  }

  async onModuleInit() {
    await this.$connect();
    try {
      await this.$queryRaw`SELECT 1`;
    } catch {
      const target = describeDatabaseUrl(process.env.DATABASE_URL);
      this.logger.error(
        `Cannot reach Postgres at ${target}. Start it first: ` +
          'cd "$TEMP/pg-embed" && node start.mjs  (embedded instance on port 5433).',
      );
      throw new Error(`Postgres unreachable at ${target}`);
    }
    this.logger.log('Notification Service Prisma connected');
  }

  async onModuleDestroy() {
    await this.$disconnect();
    this.logger.log('Notification Service Prisma disconnected');
  }
}
