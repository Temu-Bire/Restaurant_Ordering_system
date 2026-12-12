import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { MessagingService } from '@app/messaging/messaging.service.js';
import { PaymentsService } from '../payments/payments.service.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
import { PaymentVerificationOutcome } from '../payments/dto/verify-payment.dto.js';

@Injectable()
export class PaymentEventConsumer implements OnModuleInit {
  private readonly logger = new Logger(PaymentEventConsumer.name);

  constructor(
    private readonly messaging: MessagingService,
    private readonly paymentsService: PaymentsService,
  ) {}

  async onModuleInit(): Promise<void> {
    const exchange = 'payment.events';

    // Consume payment.requested from Order Service
    await this.messaging.subscribe(
      exchange,
      'payment-service-payment-requested',
      EVENT_NAMES.PAYMENT_REQUESTED,
      async (event: any) => {
        this.logger.log(`Processing payment.requested: ${event.id}`);
        await this.handlePaymentRequested(event.data, event.correlationId, event.branchId);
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
        await this.handleOrderCancelled(event.data, event.correlationId, event.branchId);
      },
      'payment-service',
    );
  }

  private async handlePaymentRequested(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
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
      branchId: branchId ?? data.branchId,
    });

    // Check if payment already exists for this order
    const existingPayment = await this.paymentsService.findByOrderId(orderId);
    if (existingPayment) {
      this.logger.log(`Payment already exists for order ${orderId}, skipping initialization`);
      return;
    }

    // Initialize payment based on method
    if (method === 'MOBILE' || method === 'CARD') {
      await this.paymentsService.initiate(orderId, { provider: 'Chapa' }, customerId, 'CUSTOMER', branchId ?? data.branchId);
    } else if (method === 'CASH') {
      // Cash payments are recorded manually by the waiter, no auto-initiation
      this.logger.log(`Cash payment requested for order ${orderId}, awaiting waiter to record`);
    }
  }

  private async handleOrderCancelled(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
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
      });
    }
  }
}