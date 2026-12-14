import { Injectable, Logger, Optional, Inject } from '@nestjs/common';
import { RabbitMqPublisher } from './rabbitmq-publisher.js';
import { RabbitMqConsumer } from './rabbitmq-consumer.js';
import type { ConsumerEventEnvelope } from './rabbitmq-consumer.js';
import { TransactionalOutbox } from './transactional-outbox.js';

/**
 * Messaging Service.
 * Facade over RabbitMQ publisher, consumer, and transactional outbox.
 * Services inject this to publish and consume events.
 */
@Injectable()
export class MessagingService {
  private readonly logger = new Logger(MessagingService.name);

  constructor(
    private readonly publisher: RabbitMqPublisher,
    private readonly consumer: RabbitMqConsumer,
    @Optional() @Inject(TransactionalOutbox) private readonly outbox?: TransactionalOutbox,
  ) {}

  /**
   * Publish an event to RabbitMQ.
   */
  async publish(
    exchange: string,
    routingKey: string,
    event: {
      id: string;
      type: string;
      data: unknown;
      correlationId?: string;
      version?: number;
      occurredAt?: string;
      source?: string;
    },
    options?: { delayMs?: number; expiration?: string },
  ): Promise<void> {
    await this.publisher.publish(exchange, routingKey, event, options);
  }

  /**
   * Subscribe to events from RabbitMQ with duplicate protection.
   */
  async subscribe(
    exchange: string,
    queue: string,
    routingKey: string,
    handler: (
      event: ConsumerEventEnvelope,
      ctx: { consumerService: string },
    ) => Promise<void>,
    consumerService: string,
  ): Promise<void> {
    await this.consumer.subscribe(exchange, queue, routingKey, handler, consumerService);
  }

  /**
   * Save an event to the transactional outbox.
   * Call within a Prisma transaction for atomicity.
   */
  async saveToOutbox(
    event: { id?: string; type: string; version: number; data: unknown; occurredAt: string; correlationId: string },
    tx?: unknown,
  ): Promise<string> {
    if (!this.outbox) {
      throw new Error('TransactionalOutbox not available. Provide it in your service module.');
    }
    return this.outbox.save(event, tx);
  }

  /**
   * Publish all pending outbox entries.
   */
  async publishPendingOutbox(exchange: string): Promise<void> {
    if (!this.outbox) {
      throw new Error('TransactionalOutbox not available. Provide it in your service module.');
    }
    return this.publisher.publishPendingOutbox(exchange);
  }
}
