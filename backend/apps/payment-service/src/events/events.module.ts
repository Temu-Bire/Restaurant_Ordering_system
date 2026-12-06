import { Module } from '@nestjs/common';
import { PaymentEventConsumer } from './payment-event.consumer.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { MessagingModule } from '@app/messaging/messaging.module.js';

@Module({
  imports: [PaymentsModule, MessagingModule],
  providers: [PaymentEventConsumer],
})
export class EventsModule {}