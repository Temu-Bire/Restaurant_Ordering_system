import { Inject, Injectable, Logger } from '@nestjs/common';
import { OUTBOX_STORAGE } from './outbox-storage.js';
import type { OutboxStorage, OutboxEntry } from './outbox-storage.js';
import type { DomainEvent } from '@app/contracts';

/**
 * Transactional Outbox.
 * Services use this to save events to the outbox table within the same
 * database transaction as their business logic. A separate publisher
 * then reads from the outbox and dispatches to RabbitMQ.
 *
 * libs/messaging defines the interface; each service provides its own
 * Prisma-based implementation of OutboxStorage.
 */
@Injectable()
export class TransactionalOutbox {
  private readonly logger = new Logger(TransactionalOutbox.name);

  constructor(@Inject(OUTBOX_STORAGE) private readonly outboxStorage: OutboxStorage) {}

  /**
   * Save an event to the outbox.
   * Call this within your Prisma transaction ($transaction) so the outbox
   * entry is committed atomically with the business data.
   *
   * @param event - The domain event to save
   * @param tx - Optional Prisma transaction client for atomicity
   */
  async save<T>(
    event: Omit<DomainEvent<T>, 'id'> & { id?: string },
    tx?: unknown,
  ): Promise<string> {
    const data = event.data as Record<string, any> | undefined;
    const entry: Omit<OutboxEntry, 'id' | 'createdAt' | 'updatedAt'> = {
      aggregateId: data?.aggregateId ?? data?.orderId ?? data?.userId ?? 'unknown',
      aggregateType: event.type.split('.')[0],
      eventType: event.type,
      eventVersion: event.version,
      payload: event.data,
      occurredAt: new Date(event.occurredAt),
      correlationId: event.correlationId,
      branchId: event.branchId,
      processed: false,
      retryCount: 0,
    };

    const id = await this.outboxStorage.save(entry, tx);
    this.logger.debug(`Saved event ${event.type} to outbox (id: ${id})`);
    return id;
  }
}