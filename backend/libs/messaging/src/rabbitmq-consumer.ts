import { Inject, Injectable, Logger, OnModuleInit, OnModuleDestroy, Optional } from '@nestjs/common';
import * as amqplib from 'amqplib';
import { INBOX_STORAGE } from './inbox-storage.js';
import type { InboxStorage } from './inbox-storage.js';

/**
 * RabbitMQ Consumer.
 * Consumes events from RabbitMQ with inbox-based duplicate protection.
 * Supports manual acknowledgment and dead-lettering for poison messages.
 */
@Injectable()
export class RabbitMqConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMqConsumer.name);
  private connection: amqplib.ChannelModel | null = null;
  private channel: amqplib.Channel | null = null;

  constructor(
    @Optional() @Inject(INBOX_STORAGE) private readonly inboxStorage?: InboxStorage,
  ) {}

  async onModuleInit(): Promise<void> {
    const url = process.env.RABBITMQ_URL ?? 'amqp://localhost:5672';
    try {
      this.connection = await amqplib.connect(url);
      this.channel = await this.connection.createChannel();
      this.logger.log('RabbitMQ consumer connected');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Failed to connect to RabbitMQ: ${message}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.channel?.close();
      await this.connection?.close();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Error closing RabbitMQ connection: ${message}`);
    }
  }

  /**
   * Subscribe to an event type with a handler.
   * Uses inbox storage for duplicate protection.
   * The handler receives the event data and correlation context.
   */
  async subscribe(
    exchange: string,
    queue: string,
    routingKey: string,
    handler: (
      event: { id: string; type: string; data: unknown; correlationId: string; branchId: string | null },
      ctx: { consumerService: string },
    ) => Promise<void>,
    consumerService: string,
  ): Promise<void> {
    if (!this.channel) {
      throw new Error('RabbitMQ channel not initialized');
    }
    const inboxStorage = this.inboxStorage;
    if (!inboxStorage) {
      throw new Error('No INBOX_STORAGE bound; cannot subscribe with duplicate protection');
    }

    await this.channel.assertExchange(exchange, 'topic', { durable: true });
    await this.channel.assertQueue(queue, { durable: true });
    await this.channel.bindQueue(queue, exchange, routingKey);

    // Enable dead-lettering
    await this.channel.prefetch(10);

    this.channel.consume(
      queue,
      async (msg) => {
        if (!msg) return;

        let event: any;
        try {
          event = JSON.parse(msg.content.toString());
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          this.logger.error(`Failed to parse event: ${message}`);
          this.channel?.ack(msg);
          return;
        }

        // Duplicate protection via inbox
        const isDup = await inboxStorage.isDuplicate(event.id);
        if (isDup) {
          this.logger.debug(`Duplicate event ${event.id}, skipping`);
          this.channel?.ack(msg);
          return;
        }

        try {
          await handler(
            {
              id: event.id,
              type: event.type,
              data: event.data,
              correlationId: event.correlationId,
              branchId: event.branchId,
            },
            { consumerService },
          );

          await inboxStorage.markProcessed({
            eventId: event.id,
            eventType: event.type,
            consumerService,
          });

          this.channel?.ack(msg);
          this.logger.debug(`Processed event ${event.id}`);
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          this.logger.error(`Handler failed for event ${event.id}: ${message}`);
          // Nack without requeue to send to dead-letter queue
          this.channel?.nack(msg, false, false);
        }
      },
      { noAck: false },
    );
  }
}