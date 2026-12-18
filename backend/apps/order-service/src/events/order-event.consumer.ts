import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { MessagingService } from '@app/messaging/messaging.service.js';
import {
  resolveKitchenEventsExchange,
  resolvePaymentEventsExchange,
} from '@app/messaging/exchanges.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
import { OrderLifecycleService } from '../orders/order-lifecycle.service.js';

/**
 * Order Service event consumers.
 *
 * Completes the event return path that the PDF requires:
 *   payment.succeeded -> order PAID + CONFIRMED -> order.confirmed (Kitchen)
 *   payment.failed    -> order FAILED/CANCELLED + stock released
 *   kitchen.ticket-ready -> order READY -> order.ready
 *
 * Consumers are inbox-protected by RabbitMqConsumer and every handler is
 * idempotent, so at-least-once delivery is safe.
 */
@Injectable()
export class OrderEventConsumer implements OnModuleInit {
  private readonly logger = new Logger(OrderEventConsumer.name);

  constructor(
    private readonly messaging: MessagingService,
    private readonly lifecycle: OrderLifecycleService,
  ) {}

  async onModuleInit(): Promise<void> {
    const paymentExchange = resolvePaymentEventsExchange();
    const kitchenExchange = resolveKitchenEventsExchange();

    await this.messaging.subscribe(
      paymentExchange,
      'order-service-payment-succeeded',
      EVENT_NAMES.PAYMENT_SUCCEEDED,
      async (event: any) => {
        const data = event.data ?? {};
        this.logger.log(`payment.succeeded for order ${data.orderId}`);
        await this.lifecycle.applyPaymentSuccess(
          data.orderId,
          data.paymentId,
          event.correlationId ?? '',
        );
      },
      'order-service',
    );

    await this.messaging.subscribe(
      paymentExchange,
      'order-service-payment-failed',
      EVENT_NAMES.PAYMENT_FAILED,
      async (event: any) => {
        const data = event.data ?? {};
        this.logger.log(`payment.failed for order ${data.orderId}`);
        await this.lifecycle.applyPaymentFailure(
          data.orderId,
          data.reason,
          event.correlationId ?? '',
        );
      },
      'order-service',
    );

    await this.messaging.subscribe(
      kitchenExchange,
      'order-service-kitchen-preparation-updated',
      EVENT_NAMES.KITCHEN_PREPARATION_UPDATED,
      async (event: any) => {
        const data = event.data ?? {};
        this.logger.log(`kitchen.preparation-updated for order ${data.orderId}`);
        if (data.status === 'IN_PROGRESS') {
          await this.lifecycle.applyKitchenPreparing(data.orderId, event.correlationId ?? '');
        }
      },
      'order-service',
    );

    await this.messaging.subscribe(
      kitchenExchange,
      'order-service-kitchen-ticket-ready',
      EVENT_NAMES.KITCHEN_TICKET_READY,
      async (event: any) => {
        const data = event.data ?? {};
        this.logger.log(`kitchen.ticket-ready for order ${data.orderId}`);
        await this.lifecycle.applyKitchenReady(data.orderId, event.correlationId ?? '');
      },
      'order-service',
    );

    this.logger.log('Order event consumers subscribed (payment + kitchen)');
  }
}
