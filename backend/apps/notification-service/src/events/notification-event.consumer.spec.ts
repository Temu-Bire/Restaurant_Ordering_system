import { describe, expect, it, vi } from 'vitest';
import { NotificationEventConsumer } from './notification-event.consumer.js';
import { renderEmail } from '../email/email-templates.js';

type Handler = (event: any) => Promise<void>;

function setup() {
  const handlers = new Map<string, Handler>();
  const messaging = {
    subscribe: vi.fn(async (_exchange: string, _queue: string, routingKey: string, handler: Handler) => {
      handlers.set(routingKey, handler);
    }),
  };
  const notifications = {
    create: vi.fn(async (draft: any) => ({ id: 'n-1', ...draft })),
    broadcast: vi.fn(),
  };
  const consumer = new NotificationEventConsumer(messaging as any, notifications as any);
  return { consumer, handlers, notifications };
}

describe('NotificationEventConsumer', () => {
  it('notifies the customer when preparation starts (order.preparing)', async () => {
    const { consumer, handlers, notifications } = setup();
    await consumer.onModuleInit();

    const handler = handlers.get('order.preparing');
    expect(handler).toBeDefined();

    await handler!({
      data: { orderId: 'order-1', orderNumber: 7, customerId: 'cust-1' },
    });

    expect(notifications.create).toHaveBeenCalledTimes(1);
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'cust-1',
        type: 'order.preparing',
        data: expect.objectContaining({ orderId: 'order-1', orderNumber: 7, status: 'PREPARING' }),
      }),
    );
  });

  it('renders built-in email templates with order data', () => {
    const email = renderEmail({
      type: 'order.ready',
      title: 'Order #7 is ready',
      body: 'Your food is ready.',
      data: { orderNumber: 7 },
    });
    expect(email.subject).toContain('#7');
    expect(email.text).toContain('Your food is ready.');
    expect(email.text).toContain('Restaurant Ordering System');
  });
});
