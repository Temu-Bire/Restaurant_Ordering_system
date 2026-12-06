import { Injectable, Logger } from '@nestjs/common';
import { NotificationDeliveryAdapter, SmsNotificationData } from './delivery.adapter.js';

/**
 * Log-only SMS adapter for MVP.
 * Logs SMS details instead of actually sending.
 * Replace with real provider (Twilio, Vonage, etc.) when approved.
 */
@Injectable()
export class LogOnlySmsAdapter implements NotificationDeliveryAdapter {
  private readonly logger = new Logger(LogOnlySmsAdapter.name);

  async send(notification: {
    recipientUserId: string;
    title: string;
    message: string;
    type: string;
    metadata?: Record<string, any>;
  }): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const smsData: SmsNotificationData = {
      to: notification.metadata?.phone ?? `+1-555-${String(notification.recipientUserId).slice(-7)}`,
      body: `${notification.title}: ${notification.message}`,
    };

    this.logger.log(`[SMS-LOG] Would send SMS:`, {
      to: smsData.to,
      body: smsData.body,
      type: notification.type,
      userId: notification.recipientUserId,
    });

    // In MVP, we always "succeed" but log that it's a log-only adapter
    return {
      success: true,
      messageId: `log-sms-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      error: 'LOG_ONLY_ADAPTER: SMS not actually sent - using log-only adapter for MVP',
    };
  }
}