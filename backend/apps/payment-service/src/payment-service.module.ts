import { Module } from '@nestjs/common';
import { PaymentServiceController } from './payment-service.controller.js';
import { PaymentServiceService } from './payment-service.service.js';
import { PaymentsModule } from './payments/payments.module.js';
import { CashSessionsModule } from './cash-sessions/cash-sessions.module.js';

@Module({
  imports: [PaymentsModule, CashSessionsModule],
  controllers: [PaymentServiceController],
  providers: [PaymentServiceService],
})
export class PaymentServiceModule {}
