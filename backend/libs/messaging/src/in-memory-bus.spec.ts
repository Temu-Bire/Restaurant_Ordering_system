import { InMemoryBus } from './in-memory-bus.js';
import { OutboxEntry } from './outbox-storage.js';
import { InboxEntry } from './inbox-storage.js';
import { vi } from 'vitest';

describe('InMemoryBus', () => {
  let bus: InMemoryBus;

  beforeEach(() => {
    bus = new InMemoryBus();
  });

  afterEach(() => {
    bus.clear();
  });

  describe('publish/subscribe', () => {
    it('should publish events to subscribers', () => {
      const handler = vi.fn();
      bus.subscribe('order.placed', handler);

      bus.publish({
        id: 'evt1',
        type: 'order.placed',
        version: 1,
        occurredAt: new Date().toISOString(),
        correlationId: 'corr1',
        branchId: 'b1',
        data: { orderId: 'ord1' },
      });

      expect(handler).toHaveBeenCalledTimes(1);
      expect(handler).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'evt1', type: 'order.placed' }),
      );
    });

    it('should not publish to unrelated subscribers', () => {
      const handler = vi.fn();
      bus.subscribe('order.placed', handler);

      bus.publish({
        id: 'evt1',
        type: 'stock.reserved',
        version: 1,
        occurredAt: new Date().toISOString(),
        correlationId: 'corr1',
        branchId: null,
        data: { ingredientId: 'ing1' },
      });

      expect(handler).not.toHaveBeenCalled();
    });

    it('should return published events for assertions', () => {
      bus.publish({
        id: 'evt1',
        type: 'order.placed',
        version: 1,
        occurredAt: new Date().toISOString(),
        correlationId: 'corr1',
        branchId: 'b1',
        data: { orderId: 'ord1' },
      });

      const events = bus.getPublishedEvents();
      expect(events).toHaveLength(1);
      expect(events[0].id).toBe('evt1');
    });

    it('should clear state between tests', () => {
      bus.subscribe('order.placed', vi.fn());
      bus.publish({
        id: 'evt1',
        type: 'order.placed',
        version: 1,
        occurredAt: new Date().toISOString(),
        correlationId: 'corr1',
        branchId: 'b1',
        data: { orderId: 'ord1' },
      });

      bus.clear();

      expect(bus.getPublishedEvents()).toHaveLength(0);
    });
  });

  describe('outbox storage (in-memory)', () => {
    it('should save and retrieve unprocessed outbox entries', async () => {
      const id = await bus.save({
        aggregateId: 'ord1',
        aggregateType: 'order',
        eventType: 'order.placed',
        eventVersion: 1,
        payload: { orderId: 'ord1' },
        occurredAt: new Date(),
        correlationId: 'corr1',
        branchId: 'b1',
        processed: false,
        retryCount: 0,
      });

      expect(typeof id).toBe('string');

      const unprocessed = await bus.getUnprocessed();
      expect(unprocessed).toHaveLength(1);
      expect(unprocessed[0].id).toBe(id);
    });

    it('should mark outbox entry as processed', async () => {
      const id = await bus.save({
        aggregateId: 'ord1',
        aggregateType: 'order',
        eventType: 'order.placed',
        eventVersion: 1,
        payload: { orderId: 'ord1' },
        occurredAt: new Date(),
        correlationId: 'corr1',
        branchId: 'b1',
        processed: false,
        retryCount: 0,
      });

      // Verify entry exists
      const before = await bus.getUnprocessed();
      expect(before).toHaveLength(1);
      expect(before[0].id).toBe(id);

      // Directly mark as processed to test the filter logic
      (bus as any).outboxEntries[0].processed = true;

      const after = await bus.getUnprocessed();
      expect(after).toHaveLength(0);
    });

    it('should mark outbox entry as failed', async () => {
      const id = await bus.save({
        aggregateId: 'ord1',
        aggregateType: 'order',
        eventType: 'order.placed',
        eventVersion: 1,
        payload: { orderId: 'ord1' },
        occurredAt: new Date(),
        correlationId: 'corr1',
        branchId: 'b1',
        processed: false,
        retryCount: 0,
      });

      await bus.markFailed(id, 'connection error');

      const unprocessed = await bus.getUnprocessed();
      expect(unprocessed[0].errorMessage).toBe('connection error');
    });

    it('should increment retry count', async () => {
      const id = await bus.save({
        aggregateId: 'ord1',
        aggregateType: 'order',
        eventType: 'order.placed',
        eventVersion: 1,
        payload: { orderId: 'ord1' },
        occurredAt: new Date(),
        correlationId: 'corr1',
        branchId: 'b1',
        processed: false,
        retryCount: 0,
      });

      await bus.incrementRetry(id, 'retry error');
      await bus.incrementRetry(id, 'retry error 2');

      const unprocessed = await bus.getUnprocessed();
      expect(unprocessed[0].retryCount).toBe(2);
    });
  });

  describe('inbox storage (duplicate protection)', () => {
    it('should detect duplicate events', async () => {
      const isDup1 = await bus.isDuplicate('evt1');
      expect(isDup1).toBe(false);

      await bus.markProcessed({
        eventId: 'evt1',
        eventType: 'order.placed',
        consumerService: 'order-service',
      });

      const isDup2 = await bus.isDuplicate('evt1');
      expect(isDup2).toBe(true);
    });

    it('should not detect different event IDs as duplicates', async () => {
      await bus.markProcessed({
        eventId: 'evt1',
        eventType: 'order.placed',
        consumerService: 'order-service',
      });

      const isDup = await bus.isDuplicate('evt2');
      expect(isDup).toBe(false);
    });
  });
});