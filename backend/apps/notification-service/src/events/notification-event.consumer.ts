import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { MessagingService } from '@app/messaging/messaging.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { NotificationsGateway } from '../gateways/notifications.gateway.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { NotificationType, NotificationChannel } from '@prisma/client-notification';
import { LogOnlyEmailAdapter } from '../delivery/log-only-email.adapter.js';
import { LogOnlySmsAdapter } from '../delivery/log-only-sms.adapter.js';

@Injectable()
export class NotificationEventConsumer implements OnModuleInit {
  private readonly logger = new Logger(NotificationEventConsumer.name);

  constructor(
    private readonly messaging: MessagingService,
    private readonly notificationsService: NotificationsService,
    private readonly notificationsGateway: NotificationsGateway,
    private readonly prisma: PrismaService,
    private readonly transactionalOutbox: TransactionalOutbox,
    private readonly emailAdapter: LogOnlyEmailAdapter,
    private readonly smsAdapter: LogOnlySmsAdapter,
  ) {}

  async onModuleInit(): Promise<void> {
    const exchange = 'notification.events';

    // Identity events
    await this.subscribe(exchange, 'user-registered', EVENT_NAMES.USER_REGISTERED, this.handleUserRegistered);
    await this.subscribe(exchange, 'user-updated', EVENT_NAMES.USER_UPDATED, this.handleUserUpdated);
    await this.subscribe(exchange, 'user-disabled', EVENT_NAMES.USER_DISABLED, this.handleUserDisabled);

    // Order events
    await this.subscribe(exchange, 'order-placed', EVENT_NAMES.ORDER_PLACED, this.handleOrderPlaced);
    await this.subscribe(exchange, 'order-confirmed', EVENT_NAMES.ORDER_CONFIRMED, this.handleOrderConfirmed);
    await this.subscribe(exchange, 'order-completed', EVENT_NAMES.ORDER_COMPLETED, this.handleOrderCompleted);
    await this.subscribe(exchange, 'order-cancelled', EVENT_NAMES.ORDER_CANCELLED, this.handleOrderCancelled);

    // Payment events
    await this.subscribe(exchange, 'payment-succeeded', EVENT_NAMES.PAYMENT_SUCCEEDED, this.handlePaymentSucceeded);
    await this.subscribe(exchange, 'payment-failed', EVENT_NAMES.PAYMENT_FAILED, this.handlePaymentFailed);
    await this.subscribe(exchange, 'payment-refunded', EVENT_NAMES.PAYMENT_REFUNDED, this.handlePaymentRefunded);

    // Kitchen events
    await this.subscribe(exchange, 'kitchen-ticket-ready', EVENT_NAMES.KITCHEN_TICKET_READY, this.handleKitchenTicketReady);

    // Inventory events
    await this.subscribe(exchange, 'stock-low', EVENT_NAMES.STOCK_LOW, this.handleStockLow);
    await this.subscribe(exchange, 'stock-item-out', EVENT_NAMES.STOCK_ITEM_OUT, this.handleStockItemOut);
    await this.subscribe(exchange, 'stock-item-restored', EVENT_NAMES.STOCK_ITEM_RESTORED, this.handleStockItemRestored);

    // Workforce events
    await this.subscribe(exchange, 'shift-assigned', EVENT_NAMES.SHIFT_CLOCKED_IN, this.handleShiftAssigned);
    await this.subscribe(exchange, 'attendance-recorded', EVENT_NAMES.SHIFT_CLOCKED_OUT, this.handleAttendanceRecorded);

    // Engagement events (these event names need to be added to contracts)
    // await this.subscribe(exchange, 'points-awarded', 'engagement.points-awarded', this.handlePointsAwarded);
    // await this.subscribe(exchange, 'promotion-created', 'engagement.promotion-created', this.handlePromotionCreated);
  }

  private async subscribe(
    exchange: string,
    queueSuffix: string,
    eventType: string,
    handler: (data: any, correlationId: string, branchId: string | null) => Promise<void>,
  ): Promise<void> {
    await this.messaging.subscribe(
      exchange,
      `notification-service-${queueSuffix}`,
      eventType,
      async (event: any) => {
        this.logger.log(`Processing ${eventType}: ${event.id}`);
        try {
          await handler.call(this, event.data, event.correlationId, event.branchId);
        } catch (error: unknown) {
          this.logger.error(`Failed to process ${eventType}: ${error instanceof Error ? error.message : 'Unknown error'}`, error instanceof Error ? error.stack : undefined);
        }
      },
      'notification-service',
    );
  }

  // ============================================================================
  // Event Handlers
  // ============================================================================

  private async handleUserRegistered(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    await this.createAndDeliverNotification({
      recipientUserId: data.userId,
      type: NotificationType.USER_REGISTRATION,
      title: 'Welcome!',
      message: `Welcome to our restaurant platform, ${data.fullName}!`,
      branchId,
      relatedEntityId: data.userId,
      relatedEntityType: 'USER',
      channels: [NotificationChannel.IN_APP, NotificationChannel.EMAIL],
      correlationId,
    });
  }

  private async handleUserUpdated(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    // Notify user of profile update
    await this.createAndDeliverNotification({
      recipientUserId: data.userId,
      type: NotificationType.SYSTEM_EVENT,
      title: 'Profile Updated',
      message: 'Your profile has been updated successfully.',
      branchId,
      relatedEntityId: data.userId,
      relatedEntityType: 'USER',
      channels: [NotificationChannel.IN_APP],
      correlationId,
    });
  }

  private async handleUserDisabled(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    // Notify user of account disable
    await this.createAndDeliverNotification({
      recipientUserId: data.userId,
      type: NotificationType.SYSTEM_EVENT,
      title: 'Account Disabled',
      message: 'Your account has been disabled. Please contact support.',
      branchId,
      relatedEntityId: data.userId,
      relatedEntityType: 'USER',
      channels: [NotificationChannel.IN_APP, NotificationChannel.EMAIL],
      correlationId,
    });
  }

  private async handleOrderPlaced(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    // Notify customer
    await this.createAndDeliverNotification({
      recipientUserId: data.customerId,
      type: NotificationType.ORDER_CONFIRMATION,
      title: 'Order Placed',
      message: `Your order #${data.orderNumber} has been placed and is being processed.`,
      branchId: data.branchId,
      relatedEntityId: data.orderId,
      relatedEntityType: 'ORDER',
      channels: [NotificationChannel.IN_APP, NotificationChannel.EMAIL, NotificationChannel.SMS],
      correlationId,
      metadata: { orderNumber: data.orderNumber, total: data.total },
    });

    // Notify branch staff (branch-wide notification)
    await this.createBranchNotification({
      branchId: data.branchId,
      type: NotificationType.NEW_ORDER,
      title: 'New Order Received',
      message: `New order #${data.orderNumber} for ${data.type}`,
      relatedEntityId: data.orderId,
      relatedEntityType: 'ORDER',
      channels: [NotificationChannel.IN_APP],
      correlationId,
    });
  }

  private async handleOrderConfirmed(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    await this.createAndDeliverNotification({
      recipientUserId: data.customerId,
      type: NotificationType.ORDER_STATUS_UPDATE,
      title: 'Order Confirmed',
      message: `Your order #${data.orderNumber} has been confirmed. Estimated prep time: ${data.prepTimeMinutes ?? 'N/A'} minutes.`,
      branchId: data.branchId,
      relatedEntityId: data.orderId,
      relatedEntityType: 'ORDER',
      channels: [NotificationChannel.IN_APP, NotificationChannel.EMAIL, NotificationChannel.SMS],
      correlationId,
      metadata: { orderNumber: data.orderNumber, prepTimeMinutes: data.prepTimeMinutes },
    });
  }

  private async handleOrderCompleted(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    await this.createAndDeliverNotification({
      recipientUserId: data.customerId,
      type: NotificationType.ORDER_STATUS_UPDATE,
      title: 'Order Completed',
      message: `Your order #${data.orderNumber} has been completed. Enjoy your meal!`,
      branchId: data.branchId,
      relatedEntityId: data.orderId,
      relatedEntityType: 'ORDER',
      channels: [NotificationChannel.IN_APP, NotificationChannel.EMAIL],
      correlationId,
      metadata: { orderNumber: data.orderNumber, total: data.total },
    });
  }

  private async handleOrderCancelled(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    await this.createAndDeliverNotification({
      recipientUserId: data.customerId,
      type: NotificationType.ORDER_CANCELLED,
      title: 'Order Cancelled',
      message: `Your order #${data.orderNumber} has been cancelled.${data.reason ? ` Reason: ${data.reason}` : ''}`,
      branchId: data.branchId,
      relatedEntityId: data.orderId,
      relatedEntityType: 'ORDER',
      channels: [NotificationChannel.IN_APP, NotificationChannel.EMAIL, NotificationChannel.SMS],
      correlationId,
      metadata: { orderNumber: data.orderNumber, reason: data.reason },
    });
  }

  private async handlePaymentSucceeded(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    await this.createAndDeliverNotification({
      recipientUserId: data.customerId,
      type: NotificationType.PAYMENT_SUCCESS,
      title: 'Payment Successful',
      message: `Payment of ${data.amount} ${data.currency} for order #${data.orderNumber} was successful.`,
      branchId: data.branchId,
      relatedEntityId: data.orderId,
      relatedEntityType: 'PAYMENT',
      channels: [NotificationChannel.IN_APP, NotificationChannel.EMAIL],
      correlationId,
      metadata: { amount: data.amount, currency: data.currency, method: data.method },
    });
  }

  private async handlePaymentFailed(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    await this.createAndDeliverNotification({
      recipientUserId: data.customerId,
      type: NotificationType.PAYMENT_FAILURE,
      title: 'Payment Failed',
      message: `Payment of ${data.amount} ${data.currency} for order #${data.orderNumber} failed. Reason: ${data.reason}`,
      branchId: data.branchId,
      relatedEntityId: data.orderId,
      relatedEntityType: 'PAYMENT',
      channels: [NotificationChannel.IN_APP, NotificationChannel.EMAIL, NotificationChannel.SMS],
      correlationId,
      metadata: { amount: data.amount, currency: data.currency, reason: data.reason },
    });
  }

  private async handlePaymentRefunded(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    await this.createAndDeliverNotification({
      recipientUserId: data.customerId,
      type: NotificationType.PAYMENT_REFUNDED,
      title: 'Refund Processed',
      message: `Refund of ${data.amount} ${data.currency} for order #${data.orderNumber} has been processed. Reason: ${data.reason}`,
      branchId: data.branchId,
      relatedEntityId: data.orderId,
      relatedEntityType: 'PAYMENT',
      channels: [NotificationChannel.IN_APP, NotificationChannel.EMAIL],
      correlationId,
      metadata: { amount: data.amount, currency: data.currency, reason: data.reason },
    });
  }

  private async handleKitchenTicketReady(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    // This would need customer ID from the order - for now we'll notify branch staff
    await this.createBranchNotification({
      branchId: data.branchId,
      type: NotificationType.KITCHEN_TICKET_READY,
      title: 'Order Ready',
      message: `Order #${data.orderNumber} is ready for pickup/delivery.`,
      relatedEntityId: data.orderId,
      relatedEntityType: 'KITCHEN_TICKET',
      channels: [NotificationChannel.IN_APP],
      correlationId,
    });
  }

  private async handleStockLow(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    // Notify inventory clerks and branch managers
    await this.createBranchNotification({
      branchId: data.branchId,
      type: NotificationType.STOCK_LOW,
      title: 'Low Stock Alert',
      message: `${data.ingredientName} is running low (${data.currentStock} / ${data.minimumStock})`,
      relatedEntityId: data.ingredientId,
      relatedEntityType: 'INGREDIENT',
      channels: [NotificationChannel.IN_APP, NotificationChannel.EMAIL],
      correlationId,
    });
  }

  private async handleStockItemOut(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    await this.createBranchNotification({
      branchId: data.branchId,
      type: NotificationType.STOCK_ITEM_OUT,
      title: 'Item Out of Stock',
      message: `${data.ingredientName} is out of stock!`,
      relatedEntityId: data.ingredientId,
      relatedEntityType: 'INGREDIENT',
      channels: [NotificationChannel.IN_APP, NotificationChannel.EMAIL, NotificationChannel.SMS],
      correlationId,
    });
  }

  private async handleStockItemRestored(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    await this.createBranchNotification({
      branchId: data.branchId,
      type: NotificationType.STOCK_ITEM_RESTORED,
      title: 'Stock Restored',
      message: `${data.ingredientName} stock restored (${data.previousStock} → ${data.newStock})`,
      relatedEntityId: data.ingredientId,
      relatedEntityType: 'INGREDIENT',
      channels: [NotificationChannel.IN_APP],
      correlationId,
    });
  }

  private async handleShiftAssigned(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    // Note: The event type is SHIFT_CLOCKED_IN but the data might be shift assignment
    // We'll handle both clock-in and shift assignment
    await this.createAndDeliverNotification({
      recipientUserId: data.employeeId, // This would need mapping from employeeId to userId
      type: NotificationType.SHIFT_ASSIGNED,
      title: 'Shift Assigned',
      message: `You have been assigned to ${data.shiftName} on ${data.date}`,
      branchId: data.branchId,
      relatedEntityId: data.shiftId,
      relatedEntityType: 'SHIFT',
      channels: [NotificationChannel.IN_APP, NotificationChannel.EMAIL],
      correlationId,
    });
  }

  private async handleAttendanceRecorded(
    data: any,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    const action = data.type === 'CLOCK_IN' ? 'clocked in' : 'clocked out';
    
    // Notify employee
    await this.createAndDeliverNotification({
      recipientUserId: data.employeeId, // Would need employeeId -> userId mapping
      type: NotificationType.ATTENDANCE_RECORDED,
      title: `Shift ${action.charAt(0).toUpperCase() + action.slice(1)}`,
      message: `You have ${action} at ${data.clockedAt ? new Date(data.clockedAt).toLocaleTimeString() : 'unknown time'}`,
      branchId: data.branchId,
      relatedEntityId: data.timeClockEntryId,
      relatedEntityType: 'TIME_CLOCK_ENTRY',
      channels: [NotificationChannel.IN_APP],
      correlationId,
    });

    // Notify branch manager for late arrivals
    if (data.type === 'CLOCK_IN' && data.status === 'LATE') {
      await this.createBranchNotification({
        branchId: data.branchId,
        type: NotificationType.ATTENDANCE_RECORDED,
        title: 'Late Arrival Alert',
        message: `${data.employeeName} clocked in late`,
        relatedEntityId: data.timeClockEntryId,
        relatedEntityType: 'TIME_CLOCK_ENTRY',
        channels: [NotificationChannel.IN_APP],
        correlationId,
      });
    }
  }

  // ============================================================================
  // Helper Methods
  // ============================================================================

  private async createAndDeliverNotification(params: {
    recipientUserId: string;
    type: NotificationType;
    title: string;
    message: string;
    branchId: string | null;
    relatedEntityId?: string;
    relatedEntityType?: string;
    channels: NotificationChannel[];
    correlationId: string;
    metadata?: Record<string, any>;
  }): Promise<void> {
    // Check preferences for each channel
    for (const channel of params.channels) {
      const shouldDeliver = await this.notificationsService.shouldDeliver(
        params.recipientUserId,
        params.type,
        channel,
      );

      if (!shouldDeliver) {
        this.logger.log(`Skipping ${channel} delivery for user ${params.recipientUserId} (preferences)`);
        continue;
      }

      // Create notification record
      const notification = await this.notificationsService.create({
        recipientUserId: params.recipientUserId,
        branchId: params.branchId ?? undefined,
        title: params.title,
        message: params.message,
        type: params.type,
        channel,
        relatedEntityId: params.relatedEntityId,
        relatedEntityType: params.relatedEntityType,
      });

      // Deliver based on channel
      await this.deliverNotification(notification, channel, params.metadata);
    }
  }

  private async createBranchNotification(params: {
    branchId: string;
    type: NotificationType;
    title: string;
    message: string;
    relatedEntityId?: string;
    relatedEntityType?: string;
    channels: NotificationChannel[];
    correlationId: string;
  }): Promise<void> {
    // In a real implementation, this would:
    // 1. Get all users in the branch with appropriate roles
    // 2. Create notifications for each
    // For MVP, we'll create a single branch-scoped notification
    // that can be fetched by authorized branch staff
    
    const notification = await this.notificationsService.create({
      recipientUserId: 'branch-broadcast', // Special marker for branch-wide
      branchId: params.branchId,
      title: params.title,
      message: params.message,
      type: params.type,
      channel: NotificationChannel.IN_APP,
      relatedEntityId: params.relatedEntityId,
      relatedEntityType: params.relatedEntityType,
    });

    // Emit real-time to branch room
    await this.notificationsGateway.sendToBranch(params.branchId, 'notification', {
      ...notification,
      isBranchBroadcast: true,
    });
  }

  private async deliverNotification(
    notification: any,
    channel: NotificationChannel,
    metadata?: Record<string, any>,
  ): Promise<void> {
    const deliveryData = {
      recipientUserId: notification.recipientUserId,
      title: notification.title,
      message: notification.message,
      type: notification.type,
      metadata: { ...metadata, notificationId: notification.id },
    };

    let result: { success: boolean; messageId?: string; error?: string };

    switch (channel) {
      case NotificationChannel.IN_APP:
        // Real-time delivery via Socket.IO
        if (this.notificationsGateway.isUserConnected(notification.recipientUserId)) {
          await this.notificationsGateway.sendToUser(notification.recipientUserId, 'notification', notification);
        }
        await this.notificationsService.markAsSent(notification.id);
        return;

      case NotificationChannel.EMAIL:
        result = await this.emailAdapter.send(deliveryData);
        break;

      case NotificationChannel.SMS:
        result = await this.smsAdapter.send(deliveryData);
        break;

      case NotificationChannel.PUSH:
        // Not implemented in MVP
        result = { success: false, error: 'Push notifications not implemented in MVP' };
        break;

      default:
        result = { success: false, error: `Unknown channel: ${channel}` };
    }

    if (result.success) {
      await this.notificationsService.markAsSent(notification.id);
    } else {
      await this.notificationsService.markAsFailed(notification.id, result.error ?? 'Unknown error');
    }

    // Publish notification.sent or notification.failed event
    await this.publishDeliveryEvent(notification.id, result);
  }

  private async publishDeliveryEvent(
    notificationId: string,
    result: { success: boolean; messageId?: string; error?: string },
  ): Promise<void> {
    const eventType = result.success ? 'notification.sent' : 'notification.failed';
    const event = {
      id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      type: eventType,
      version: 1,
      data: {
        notificationId,
        messageId: result.messageId,
        error: result.error,
      },
      occurredAt: new Date().toISOString(),
      correlationId: `delivery-${notificationId}`,
      branchId: null,
    };

    await this.transactionalOutbox.save(event);
  }
}