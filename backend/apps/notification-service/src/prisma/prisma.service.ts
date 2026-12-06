import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client-notification';

/**
 * Prisma Service for Notification Service.
 * Each service owns its own Prisma client and database connection.
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    await this.$connect();
    this.logger.log('Notification Service Prisma connected');
  }

  async onModuleDestroy() {
    await this.$disconnect();
    this.logger.log('Notification Service Prisma disconnected');
  }
}