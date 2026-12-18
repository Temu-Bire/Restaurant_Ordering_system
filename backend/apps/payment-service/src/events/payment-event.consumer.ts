import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { MessagingService } from '@app/messaging/messaging.service.js';
import { PaymentsService } from '../payments/payments.service.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
import { resolveOrderEventsExchange } from '@app/messaging/exchanges.js';
import { PaymentVerificationOutcome } from '../payments/dto/verify-payment.dto.js';

@Injectable()
export class PaymentEventConsumer implements OnModuleInit {
  private readonly logger = new Logger(PaymentEventConsumer.name);

  constructor(
    private readonly messaging: MessagingService,
    private readonly paymentsService: PaymentsService,
  ) {}

  async onModuleInit(): Promise<void> {
    const exchange = resolveOrderEventsExchange();

    // Consume payment.requested from Order Service
    await this.messaging.subscribe(
      exchange,
      'payment-service-payment-requested',
      EVENT_NAMES.PAYMENT_REQUESTED,
      async (event: any) => {
        this.logger.log(`Processing payment.requested: ${event.id}`);
        await this.handlePaymentRequested(event.data);
      },
      'payment-service',
    );

    // Consume order.cancelled from Order Service
    await this.messaging.subscribe(
      exchange,
      'payment-service-order-cancelled',
      EVENT_NAMES.ORDER_CANCELLED,
      async (event: any) => {
        this.logger.log(`Processing order.cancelled: ${event.id}`);
        await this.handleOrderCancelled(event.data);
      },
      'payment-service',
    );
  }

  private async handlePaymentRequested(data: any): Promise<void> {
    const { orderId, orderNumber, amount, currency, method, customerId, customerName } = data;

    // Store order snapshot for local reference
    await this.paymentsService.storeOrderSnapshot({
      orderId,
      orderNumber,
      customerId,
      customerName,
      amount,
      currency,
      method,
    });

    // The snapshot is all this consumer needs to create. Payment initiation is
    // driven explicitly by the client (POST /payments/order/:id/initiate) or by
    // the verify fallback, so a checkout page never ends up with two different
    // txRefs racing each other.
    this.logger.log(`Order snapshot stored for order ${orderId} (${method ?? 'MOBILE'})`);
  }

  private async handleOrderCancelled(data: any): Promise<void> {
    const { orderId } = data;

    const payment = await this.paymentsService.findByOrderId(orderId);
    if (!payment) {
      this.logger.log(`No payment found for cancelled order ${orderId}`);
      return;
    }

    // If payment is pending, mark as cancelled/failed
    if (payment.status === 'PENDING') {
      this.logger.log(`Marking payment ${payment.id} as cancelled due to order cancellation`);
      await this.paymentsService.verify(payment.id, {
        outcome: PaymentVerificationOutcome.CANCELLED,
        transactionRef: payment.txRef,
      }, true);
    }
  }
}