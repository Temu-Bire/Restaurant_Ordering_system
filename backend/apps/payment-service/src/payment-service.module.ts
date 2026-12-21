import { Module, OnModuleInit, Logger } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from '@app/common/auth/jwt-auth.guard.js';
import { RolesGuard } from '@app/common/auth/roles.guard.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CommonModule } from '@app/common/common.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { OutboxModule } from './outbox/outbox.module.js';
import { InboxModule } from './inbox/inbox.module.js';
import { MessagingModule } from '@app/messaging/messaging.module.js';
import { resolvePaymentEventsExchange } from '@app/messaging/exchanges.js';
import { PaymentsModule } from './payments/payments.module.js';
import { CashSessionsModule } from './cash-sessions/cash-sessions.module.js';
import { EventsModule } from './events/events.module.js';
import { PaymentServiceController } from './payment-service.controller.js';
import { PaymentServiceService } from './payment-service.service.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    CommonModule,
    PrismaModule,
    OutboxModule,
    InboxModule,
    MessagingModule.forRoot(resolvePaymentEventsExchange()),
    PaymentsModule,
    CashSessionsModule,
    EventsModule,
  ],
  controllers: [PaymentServiceController],
  providers: [
    PaymentServiceService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class PaymentServiceModule implements OnModuleInit {
  private readonly logger = new Logger(PaymentServiceModule.name);

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    this.logger.log('Payment Service module initialized');
    this.validateConfig();
  }

  private validateConfig() {
    const secretKey =
      this.config.get<string>('CHAPA_SECRET_KEY') ||
      this.config.get<string>('chapa.secretKey');
    if (!secretKey) {
      this.logger.warn('CHAPA_SECRET_KEY not configured - Chapa payments will not work');
    }
  }
}