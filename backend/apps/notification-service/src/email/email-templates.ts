export interface EmailTemplate {
  subject: string;
  text: string;
}

const FOOTER = '\n\n— Restaurant Ordering System';

/**
 * Built-in email templates per notification type (FR-68, §3.13). Database
 * NotificationTemplate rows (seeded from these) take precedence at send
 * time; these constants are the fallback when no row exists.
 * Placeholders: {{title}}, {{body}}, and any key from notification.data.
 */
export const BUILTIN_EMAIL_TEMPLATES: Record<string, EmailTemplate> = {
  'order.placed': {
    subject: 'Order #{{orderNumber}} received — Restaurant Ordering',
    text: '{{title}}\n\n{{body}}\n\nOrder number: {{orderNumber}}\nTotal: {{total}}' + FOOTER,
  },
  'order.confirmed': {
    subject: 'Order #{{orderNumber}} confirmed — Restaurant Ordering',
    text: '{{title}}\n\n{{body}}' + FOOTER,
  },
  'order.ready': {
    subject: 'Order #{{orderNumber}} is ready — Restaurant Ordering',
    text: '{{title}}\n\n{{body}}' + FOOTER,
  },
  'order.completed': {
    subject: 'Order #{{orderNumber}} completed — Restaurant Ordering',
    text: '{{title}}\n\n{{body}}\n\nTotal: {{total}}' + FOOTER,
  },
  'order.cancelled': {
    subject: 'Order #{{orderNumber}} cancelled — Restaurant Ordering',
    text: '{{title}}\n\n{{body}}' + FOOTER,
  },
  'payment.succeeded': {
    subject: 'Payment received — Restaurant Ordering',
    text: '{{title}}\n\n{{body}}' + FOOTER,
  },
  'payment.failed': {
    subject: 'Payment problem — Restaurant Ordering',
    text: '{{title}}\n\n{{body}}' + FOOTER,
  },
  'payment.refunded': {
    subject: 'Refund processed — Restaurant Ordering',
    text: '{{title}}\n\n{{body}}' + FOOTER,
  },
};

export interface RenderableNotification {
  type: string;
  title: string;
  body: string;
  data?: unknown;
}

export function renderTemplateString(template: string, notification: RenderableNotification): string {
  const data = (notification.data ?? {}) as Record<string, unknown>;
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_match, key: string) => {
    if (key === 'title') return notification.title;
    if (key === 'body') return notification.body;
    const value = data[key];
    return value === undefined || value === null ? '' : String(value);
  });
}

export function renderEmail(notification: RenderableNotification, override?: EmailTemplate | null): EmailTemplate {
  const template = override ?? BUILTIN_EMAIL_TEMPLATES[notification.type];
  if (!template) {
    return { subject: notification.title, text: notification.body };
  }
  return {
    subject: renderTemplateString(template.subject, notification),
    text: renderTemplateString(template.text, notification),
  };
}
