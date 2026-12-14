import { describe, expect, it, vi } from 'vitest';
import { KitchenEventConsumer } from './kitchen-event.consumer.js';

type Handler = (event: any) => Promise<void>;

function setup() {
  const handlers = new Map<string, Handler>();
  const messaging = {
    subscribe: vi.fn(async (_exchange: string, _queue: string, routingKey: string, handler: Handler) => {
      handlers.set(routingKey, handler);
    }),
  };

  let storedTicket: any = null;
  const ticketsService = {
    findByOrderId: vi.fn(async () => storedTicket),
    create: vi.fn(async (dto: any) => {
      storedTicket = { id: 'ticket-1', ...dto };
      return storedTicket;
    }),
    cancelTicket: vi.fn(async () => storedTicket),
  };
  const stationsService = {
    ensureDefaultStations: vi.fn(async () => undefined),
    findAll: vi.fn(async () => ({ data: [], meta: { page: 1, limit: 100, total: 0, totalPages: 0 } })),
  };

  const consumer = new KitchenEventConsumer(
    messaging as any,
    ticketsService as any,
    stationsService as any,
    {} as any,
  );
  return { consumer, handlers, ticketsService };
}

describe('KitchenEventConsumer (distributed behaviour)', () => {
  it('creates exactly one ticket when order.confirmed is delivered twice', async () => {
    const { consumer, handlers, ticketsService } = setup();
    await consumer.onModuleInit();

    const handler = handlers.get('order.confirmed');
    expect(handler).toBeDefined();

    const event = {
      id: 'evt-1',
      data: {
        orderId: 'order-1',
        orderNumber: 42,
        type: 'DINE_IN',
        tableId: 'table-1',
        items: [{ foodId: 'food-1', name: 'Grilled Steak', quantity: 1, unitPrice: '12.00' }],
      },
    };

    await handler!(event);
    await handler!(event);

    expect(ticketsService.create).toHaveBeenCalledTimes(1);
    expect(ticketsService.create).toHaveBeenCalledWith(
      expect.objectContaining({ orderId: 'order-1', orderNumber: 42 }),
    );
  });

  it('cancels the ticket when the order is cancelled', async () => {
    const { consumer, handlers, ticketsService } = setup();
    await consumer.onModuleInit();

    handlers.get('order.confirmed');
    const confirmed = handlers.get('order.confirmed')!;
    await confirmed({
      id: 'evt-2',
      data: {
        orderId: 'order-2',
        orderNumber: 43,
        type: 'TAKEAWAY',
        items: [{ foodId: 'food-2', name: 'Salad', quantity: 1, unitPrice: '5.00' }],
      },
    });

    const cancelled = handlers.get('order.cancelled')!;
    await cancelled({
      id: 'evt-3',
      data: { orderId: 'order-2', orderNumber: 43, reason: 'customer asked' },
    });

    expect(ticketsService.cancelTicket).toHaveBeenCalledWith('ticket-1');
  });
});
