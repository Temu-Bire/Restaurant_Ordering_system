import { describe, expect, it, vi } from 'vitest';
import { OrderEventConsumer } from './order-event.consumer.js';

type Handler = (event: any) => Promise<void>;

function setup() {
  const handlers = new Map<string, Handler>();
  const messaging = {
    subscribe: vi.fn(async (_exchange: string, _queue: string, routingKey: string, handler: Handler) => {
      handlers.set(routingKey, handler);
    }),
  };
  const lifecycle = {
    applyPaymentSuccess: vi.fn(async () => undefined),
    applyPaymentFailure: vi.fn(async () => undefined),
    applyKitchenReady: vi.fn(async () => undefined),
  };
  const consumer = new OrderEventConsumer(messaging as any, lifecycle as any);
  return { consumer, handlers, lifecycle };
}

describe('OrderEventConsumer payment/kitchen return path', () => {
  it('payment.succeeded confirms the order (never via failure path)', async () => {
    const { consumer, handlers, lifecycle } = setup();
    await consumer.onModuleInit();

    await handlers.get('payment.succeeded')!({
      data: { orderId: 'order-1', paymentId: 'pay-1' },
      correlationId: 'corr-1',
    });

    expect(lifecycle.applyPaymentSuccess).toHaveBeenCalledWith('order-1', 'pay-1', 'corr-1');
    expect(lifecycle.applyPaymentFailure).not.toHaveBeenCalled();
  });

  it('payment.failed cancels/releases instead of confirming (compensation)', async () => {
    const { consumer, handlers, lifecycle } = setup();
    await consumer.onModuleInit();

    await handlers.get('payment.failed')!({
      data: { orderId: 'order-2', reason: 'insufficient funds' },
      correlationId: 'corr-2',
    });

    expect(lifecycle.applyPaymentFailure).toHaveBeenCalledWith(
      'order-2',
      'insufficient funds',
      'corr-2',
    );
    expect(lifecycle.applyPaymentSuccess).not.toHaveBeenCalled();
  });

  it('kitchen.ticket-ready marks the order ready', async () => {
    const { consumer, handlers, lifecycle } = setup();
    await consumer.onModuleInit();

    await handlers.get('kitchen.ticket-ready')!({
      data: { orderId: 'order-3' },
      correlationId: 'corr-3',
    });

    expect(lifecycle.applyKitchenReady).toHaveBeenCalledWith('order-3', 'corr-3');
  });
});
