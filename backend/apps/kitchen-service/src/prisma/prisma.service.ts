import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client-kitchen';

/**
 * Prisma Service for Kitchen Service.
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
    this.logger.log('Kitchen Service Prisma connected');
  }

  async onModuleDestroy() {
    await this.$disconnect();
    this.logger.log('Kitchen Service Prisma disconnected');
  }
}