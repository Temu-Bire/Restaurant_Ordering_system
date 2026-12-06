export interface NotificationDeliveryAdapter {
  send(notification: {
    recipientUserId: string;
    title: string;
    message: string;
    type: string;
    metadata?: Record<string, any>;
  }): Promise<{ success: boolean; messageId?: string; error?: string }>;
}

export interface EmailNotificationData {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface SmsNotificationData {
  to: string;
  body: string;
}