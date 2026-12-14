import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { MessagingService } from '@app/messaging/messaging.service.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
import {
  resolveOrderEventsExchange,
  resolvePaymentEventsExchange,
  resolveKitchenEventsExchange,
  resolveCatalogEventsExchange,
  resolveIdentityEventsExchange,
} from '@app/messaging/exchanges.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { NotificationDraft } from '../notifications/notifications.service.js';

const STAFF_ALL = ['ADMIN', 'WAITER', 'CHEF'];

function money(value: unknown): string {
  const amount = Number(value ?? 0);
  return `ETB ${Number.isFinite(amount) ? amount.toFixed(2) : '0.00'}`;
}

function when(value: unknown): string {
  const date = value ? new Date(String(value)) : new Date();
  if (Number.isNaN(date.getTime())) return String(value ?? '');
  return date.toLocaleString('en-GB', {
    timeZone: 'Africa/Addis_Ababa',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

/**
 * Notification event intake (FR-65).
 *
 * One consumer per event name keeps queues, retries and dead-lettering
 * isolated. Every customer-facing event persists an in-app notification and
 * pushes it over Socket.IO; selected events also enqueue an email. Operational
 * events are broadcast live to staff role rooms.
 */
@Injectable()
export class NotificationEventConsumer implements OnModuleInit {
  private readonly logger = new Logger(NotificationEventConsumer.name);

  constructor(
    private readonly messaging: MessagingService,
    private readonly notifications: NotificationsService,
  ) {}

  async onModuleInit(): Promise<void> {
    const orderExchange = resolveOrderEventsExchange();
    const paymentExchange = resolvePaymentEventsExchange();
    const kitchenExchange = resolveKitchenEventsExchange();
    const catalogExchange = resolveCatalogEventsExchange();
    const identityExchange = resolveIdentityEventsExchange();

    const orderEvents = [
      EVENT_NAMES.ORDER_PLACED,
      EVENT_NAMES.ORDER_CONFIRMED,
      EVENT_NAMES.ORDER_PREPARING,
      EVENT_NAMES.ORDER_READY,
      EVENT_NAMES.ORDER_COMPLETED,
      EVENT_NAMES.ORDER_CANCELLED,
    ];
    for (const eventName of orderEvents) {
      await this.subscribe(orderExchange, eventName);
    }

    const paymentEvents = [
      EVENT_NAMES.PAYMENT_SUCCEEDED,
      EVENT_NAMES.PAYMENT_FAILED,
      EVENT_NAMES.PAYMENT_REFUNDED,
    ];
    for (const eventName of paymentEvents) {
      await this.subscribe(paymentExchange, eventName);
    }

    const kitchenEvents = [
      EVENT_NAMES.KITCHEN_TICKET_CREATED,
      EVENT_NAMES.KITCHEN_TICKET_READY,
    ];
    for (const eventName of kitchenEvents) {
      await this.subscribe(kitchenExchange, eventName);
    }

    const catalogEvents = [
      EVENT_NAMES.RESERVATION_CREATED,
      EVENT_NAMES.RESERVATION_CANCELLED,
    ];
    for (const eventName of catalogEvents) {
      await this.subscribe(catalogExchange, eventName);
    }

    await this.subscribe(identityExchange, EVENT_NAMES.USER_REGISTERED);
  }

  private async subscribe(exchange: string, eventName: string): Promise<void> {
    const queue = `notification-service-${eventName.replace(/[^a-z0-9]+/gi, '-')}`;
    await this.messaging.subscribe(
      exchange,
      queue,
      eventName,
      async (event) => {
        await this.handle(eventName, event.data as Record<string, any>);
      },
      'notification-service',
    );
  }

  private async handle(
    eventName: string,
    data: Record<string, any>,
  ): Promise<void> {
    switch (eventName) {
      case EVENT_NAMES.ORDER_PLACED:
        return this.onOrderPlaced(data);
      case EVENT_NAMES.ORDER_CONFIRMED:
        return this.onOrderConfirmed(data);
      case EVENT_NAMES.ORDER_PREPARING:
        return this.onOrderPreparing(data);
      case EVENT_NAMES.ORDER_READY:
        return this.onOrderReady(data);
      case EVENT_NAMES.ORDER_COMPLETED:
        return this.onOrderCompleted(data);
      case EVENT_NAMES.ORDER_CANCELLED:
        return this.onOrderCancelled(data);
      case EVENT_NAMES.PAYMENT_SUCCEEDED:
        return this.onPaymentSucceeded(data);
      case EVENT_NAMES.PAYMENT_FAILED:
        return this.onPaymentFailed(data);
      case EVENT_NAMES.PAYMENT_REFUNDED:
        return this.onPaymentRefunded(data);
      case EVENT_NAMES.KITCHEN_TICKET_CREATED:
        return this.onTicketCreated(data);
      case EVENT_NAMES.KITCHEN_TICKET_READY:
        return this.onTicketReady(data);
      case EVENT_NAMES.RESERVATION_CREATED:
        return this.onReservationCreated(data);
      case EVENT_NAMES.RESERVATION_CANCELLED:
        return this.onReservationCancelled(data);
      case EVENT_NAMES.USER_REGISTERED:
        return this.onUserRegistered(data);
      default:
        this.logger.debug(`Ignoring unsupported event ${eventName}`);
    }
  }

  private async notifyCustomer(draft: NotificationDraft): Promise<void> {
    if (!draft.userId) return;
    await this.notifications.create(draft);
  }

  private async onOrderPlaced(data: Record<string, any>): Promise<void> {
    const orderNumber = data.orderNumber;
    const greeting = data.customerName ? `Thanks ${data.customerName}!` : 'Thanks!';

    await this.notifyCustomer({
      userId: data.customerId,
      type: EVENT_NAMES.ORDER_PLACED,
      title: `Order #${orderNumber} received`,
      body: `${greeting} We received your order for ${money(
        data.total,
      )}. We will confirm it shortly.`,
      data: {
        orderId: data.orderId,
        orderNumber,
        total: data.total,
        status: 'PENDING',
      },
      email: true,
    });

    this.notifications.broadcast({
      roles: ['ADMIN', 'WAITER'],
      type: EVENT_NAMES.ORDER_PLACED,
      title: `New order #${orderNumber}`,
      body: `${data.customerName ?? 'Customer'} placed a ${String(
        data.type ?? 'dine-in',
      ).toLowerCase()} order for ${money(data.total)}.`,
      data: { orderId: data.orderId, orderNumber, total: data.total },
    });
  }

  private async onOrderConfirmed(data: Record<string, any>): Promise<void> {
    await this.notifyCustomer({
      userId: data.customerId,
      type: EVENT_NAMES.ORDER_CONFIRMED,
      title: `Order #${data.orderNumber} confirmed`,
      body: 'Your order is confirmed and the kitchen is preparing it now.',
      data: {
        orderId: data.orderId,
        orderNumber: data.orderNumber,
        status: 'CONFIRMED',
      },
    });

    this.notifications.broadcast({
      roles: STAFF_ALL,
      type: EVENT_NAMES.ORDER_CONFIRMED,
      title: `Order #${data.orderNumber} confirmed`,
      body: 'A kitchen ticket has been created.',
      data: { orderId: data.orderId, orderNumber: data.orderNumber },
    });
  }

  private async onOrderPreparing(data: Record<string, any>): Promise<void> {
    await this.notifyCustomer({
      userId: data.customerId,
      type: EVENT_NAMES.ORDER_PREPARING,
      title: `Order #${data.orderNumber} is being prepared`,
      body: 'The kitchen is preparing your order now.',
      data: {
        orderId: data.orderId,
        orderNumber: data.orderNumber,
        status: 'PREPARING',
      },
    });
  }

  private async onOrderReady(data: Record<string, any>): Promise<void> {
    await this.notifyCustomer({
      userId: data.customerId,
      type: EVENT_NAMES.ORDER_READY,
      title: `Order #${data.orderNumber} is ready`,
      body: 'Your food is ready. Please collect it or let our staff serve you.',
      data: {
        orderId: data.orderId,
        orderNumber: data.orderNumber,
        status: 'READY',
      },
      email: true,
    });

    this.notifications.broadcast({
      roles: ['ADMIN', 'WAITER', 'CHEF'],
      type: EVENT_NAMES.ORDER_READY,
      title: `Order #${data.orderNumber} is ready`,
      body: 'Marked ready by the kitchen.',
      data: { orderId: data.orderId, orderNumber: data.orderNumber },
    });
  }

  private async onOrderCompleted(data: Record<string, any>): Promise<void> {
    await this.notifyCustomer({
      userId: data.customerId,
      type: EVENT_NAMES.ORDER_COMPLETED,
      title: `Order #${data.orderNumber} completed`,
      body: `Thank you for dining with us. Your total was ${money(
        data.total,
      )}.`,
      data: {
        orderId: data.orderId,
        orderNumber: data.orderNumber,
        total: data.total,
        status: 'COMPLETED',
      },
      email: true,
    });

    this.notifications.broadcast({
      roles: ['ADMIN', 'WAITER'],
      type: EVENT_NAMES.ORDER_COMPLETED,
      title: `Order #${data.orderNumber} completed`,
      body: 'The order is closed.',
      data: { orderId: data.orderId, orderNumber: data.orderNumber },
    });
  }

  private async onOrderCancelled(data: Record<string, any>): Promise<void> {
    await this.notifyCustomer({
      userId: data.customerId,
      type: EVENT_NAMES.ORDER_CANCELLED,
      title: `Order #${data.orderNumber} cancelled`,
      body: data.reason
        ? `Your order was cancelled: ${data.reason}`
        : 'Your order was cancelled.',
      data: {
        orderId: data.orderId,
        orderNumber: data.orderNumber,
        reason: data.reason ?? null,
        status: 'CANCELLED',
      },
    });

    this.notifications.broadcast({
      roles: STAFF_ALL,
      type: EVENT_NAMES.ORDER_CANCELLED,
      title: `Order #${data.orderNumber} cancelled`,
      body: data.reason ?? 'The order was cancelled.',
      data: { orderId: data.orderId, orderNumber: data.orderNumber },
    });
  }

  private async onPaymentSucceeded(data: Record<string, any>): Promise<void> {
    await this.notifyCustomer({
      userId: data.customerId,
      type: EVENT_NAMES.PAYMENT_SUCCEEDED,
      title: 'Payment received',
      body: `We received ${money(data.amount)} for order #${data.orderNumber}.`,
      data: {
        orderId: data.orderId,
        orderNumber: data.orderNumber,
        paymentId: data.paymentId,
        amount: data.amount,
        status: 'PAID',
      },
      email: true,
    });

    this.notifications.broadcast({
      roles: ['ADMIN', 'WAITER'],
      type: EVENT_NAMES.PAYMENT_SUCCEEDED,
      title: `Payment received for order #${data.orderNumber}`,
      body: `${money(data.amount)} paid via ${data.method ?? 'unknown method'}.`,
      data: { orderId: data.orderId, orderNumber: data.orderNumber },
    });
  }

  private async onPaymentFailed(data: Record<string, any>): Promise<void> {
    await this.notifyCustomer({
      userId: data.customerId,
      type: EVENT_NAMES.PAYMENT_FAILED,
      title: 'Payment failed',
      body: `Payment for order #${data.orderNumber} failed${
        data.reason ? `: ${data.reason}` : '.'
      }`,
      data: {
        orderId: data.orderId,
        orderNumber: data.orderNumber,
        paymentId: data.paymentId,
        status: 'FAILED',
      },
    });
  }

  private async onPaymentRefunded(data: Record<string, any>): Promise<void> {
    await this.notifyCustomer({
      userId: data.customerId,
      type: EVENT_NAMES.PAYMENT_REFUNDED,
      title: 'Refund processed',
      body: `A refund of ${money(data.amount)} for order #${
        data.orderNumber
      } has been processed.`,
      data: {
        orderId: data.orderId,
        orderNumber: data.orderNumber,
        paymentId: data.paymentId,
        amount: data.amount,
        status: 'REFUNDED',
      },
      email: true,
    });

    this.notifications.broadcast({
      roles: ['ADMIN', 'WAITER'],
      type: EVENT_NAMES.PAYMENT_REFUNDED,
      title: `Refund processed for order #${data.orderNumber}`,
      body: `${money(data.amount)} refunded.`,
      data: { orderId: data.orderId, orderNumber: data.orderNumber },
    });
  }

  private async onTicketCreated(data: Record<string, any>): Promise<void> {
    this.notifications.broadcast({
      roles: ['CHEF', 'ADMIN'],
      type: EVENT_NAMES.KITCHEN_TICKET_CREATED,
      title: `Kitchen ticket for order #${data.orderNumber}`,
      body: `${data.items?.length ?? 0} item(s) to prepare.`,
      data: { ticketId: data.ticketId, orderId: data.orderId },
    });
  }

  private async onTicketReady(data: Record<string, any>): Promise<void> {
    this.notifications.broadcast({
      roles: ['CHEF', 'WAITER', 'ADMIN'],
      type: EVENT_NAMES.KITCHEN_TICKET_READY,
      title: `Ticket ready for order #${data.orderNumber}`,
      body: data.tableLabel
        ? `Ready for table ${data.tableLabel}.`
        : 'The kitchen ticket is ready to serve.',
      data: { ticketId: data.ticketId, orderId: data.orderId },
    });
  }

  private async onReservationCreated(data: Record<string, any>): Promise<void> {
    await this.notifyCustomer({
      userId: data.customerId,
      type: EVENT_NAMES.RESERVATION_CREATED,
      title: 'Reservation received',
      body: `Your table for ${data.partySize} guest(s) on ${when(
        data.reservationAt,
      )} has been received.`,
      data: {
        reservationId: data.reservationId,
        tableId: data.tableId,
        partySize: data.partySize,
        reservationAt: data.reservationAt,
      },
      email: true,
    });

    this.notifications.broadcast({
      roles: ['ADMIN', 'WAITER'],
      type: EVENT_NAMES.RESERVATION_CREATED,
      title: 'New reservation',
      body: `${data.customerName ?? 'Customer'} reserved a table for ${
        data.partySize
      } on ${when(data.reservationAt)}.`,
      data: { reservationId: data.reservationId, tableId: data.tableId },
    });
  }

  private async onReservationCancelled(
    data: Record<string, any>,
  ): Promise<void> {
    if (data.customerId) {
      await this.notifyCustomer({
        userId: data.customerId,
        type: EVENT_NAMES.RESERVATION_CANCELLED,
        title: 'Reservation cancelled',
        body: 'Your table reservation has been cancelled.',
        data: {
          reservationId: data.reservationId,
          tableId: data.tableId,
        },
      });
    }

    this.notifications.broadcast({
      roles: ['ADMIN', 'WAITER'],
      type: EVENT_NAMES.RESERVATION_CANCELLED,
      title: 'Reservation cancelled',
      body: 'A table reservation was cancelled.',
      data: { reservationId: data.reservationId, tableId: data.tableId },
    });
  }

  private async onUserRegistered(data: Record<string, any>): Promise<void> {
    await this.notifyCustomer({
      userId: data.userId,
      type: EVENT_NAMES.USER_REGISTERED,
      title: 'Welcome to Arif Food',
      body: `Hi ${
        data.fullName ?? 'there'
      }, your account is ready. Browse the menu and place your first order!`,
      data: { userId: data.userId },
      email: true,
    });
  }
}
