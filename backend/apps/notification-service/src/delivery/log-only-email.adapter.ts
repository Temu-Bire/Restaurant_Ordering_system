import { Injectable, Logger } from '@nestjs/common';
import { NotificationDeliveryAdapter, EmailNotificationData } from './delivery.adapter.js';

/**
 * Log-only email adapter for MVP.
 * Logs email details instead of actually sending.
 * Replace with real provider (SendGrid, AWS SES, etc.) when approved.
 */
@Injectable()
export class LogOnlyEmailAdapter implements NotificationDeliveryAdapter {
  private readonly logger = new Logger(LogOnlyEmailAdapter.name);

  async send(notification: {
    recipientUserId: string;
    title: string;
    message: string;
    type: string;
    metadata?: Record<string, any>;
  }): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const emailData: EmailNotificationData = {
      to: notification.metadata?.email ?? `user-${notification.recipientUserId}@example.com`,
      subject: notification.title,
      html: this.generateHtml(notification),
      text: notification.message,
    };

    this.logger.log(`[EMAIL-LOG] Would send email:`, {
      to: emailData.to,
      subject: emailData.subject,
      type: notification.type,
      userId: notification.recipientUserId,
    });

    // In MVP, we always "succeed" but log that it's a log-only adapter
    return {
      success: true,
      messageId: `log-email-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      error: 'LOG_ONLY_ADAPTER: Email not actually sent - using log-only adapter for MVP',
    };
  }

  private generateHtml(notification: { title: string; message: string; type: string; metadata?: Record<string, any> }): string {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>${notification.title}</title>
      </head>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
        <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #2c3e50;">${notification.title}</h2>
          <p>${notification.message}</p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
          <p style="font-size: 12px; color: #999;">
            Notification type: ${notification.type}<br>
            This is a log-only email adapter for MVP purposes.
          </p>
        </div>
      </body>
      </html>
    `;
  }
}