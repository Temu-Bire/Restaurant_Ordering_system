import { Module, Logger } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module.js';
import { OutboxModule } from './outbox/outbox.module.js';
import { CommonModule } from '@app/common/common.module.js';
import { MessagingModule } from '@app/messaging/messaging.module.js';
import { resolveIdentityEventsExchange } from '@app/messaging/exchanges.js';
import { PrismaService } from './prisma/prisma.service.js';
import { IdentityServiceController } from './identity-service.controller.js';
import { IdentityServiceService } from './identity-service.service.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { AddressesModule } from './addresses/addresses.module.js';
import { HealthController } from './health/health.controller.js';
import { InternalController } from './internal/internal.controller.js';
import { isDemoSeedingEnabled, seedDemoUsers } from './users/demo-users.seed.js';

@Module({
  imports: [
    PrismaModule,
    OutboxModule,
    MessagingModule.forRoot(resolveIdentityEventsExchange()),
    CommonModule,
    AuthModule,
    UsersModule,
    AddressesModule,
    ThrottlerModule.forRoot([{
      ttl: Number(process.env.THROTTLE_TTL) ?? 60000,
      limit: Number(process.env.THROTTLE_LIMIT) ?? 100,
    }]),
  ],
  controllers: [IdentityServiceController, HealthController, InternalController],
  providers: [
    IdentityServiceService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class IdentityServiceModule implements OnModuleInit {
  private readonly logger = new Logger(IdentityServiceModule.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    const seedEmail = process.env.SEED_ADMIN_EMAIL;
    const seedPassword = process.env.SEED_ADMIN_PASSWORD;

    if (seedEmail && seedPassword) {
      const existing = await this.prisma.user.findUnique({
        where: { email: seedEmail },
      });

      if (!existing) {
        const bcrypt = await import('bcryptjs');
        const hashedPassword = await bcrypt.hash(seedPassword, 12);

        await this.prisma.user.create({
          data: {
            email: seedEmail,
            password: hashedPassword,
            fullName: 'System Administrator',
            globalRole: 'ADMIN' as any,
            isActive: true,
          },
        });

        this.logger.log(`ADMIN seed created: ${seedEmail}`);
      } else {
        this.logger.log(`ADMIN seed already exists: ${seedEmail}`);
      }
    } else {
      this.logger.warn(
        'SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD not set - skipping ADMIN seed',
      );
    }

    if (isDemoSeedingEnabled()) {
      await seedDemoUsers(this.prisma, this.logger);
    }
  }
}
