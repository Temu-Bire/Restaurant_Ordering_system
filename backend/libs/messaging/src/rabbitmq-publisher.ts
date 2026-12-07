import { Inject, Injectable, Logger, OnModuleInit, OnModuleDestroy, Optional } from '@nestjs/common';
import * as amqplib from 'amqplib';
import { OUTBOX_STORAGE } from './outbox-storage.js';
import type { OutboxStorage, OutboxEntry } from './outbox-storage.js';

/**
 * RabbitMQ Publisher.
 * Reads unprocessed entries from the outbox and publishes them to RabbitMQ.
 * Supports retries with delay and dead-letter queue for failed messages.
 */
@Injectable()
export class RabbitMqPublisher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMqPublisher.name);
  private connection: amqplib.ChannelModel | null = null;
  private channel: amqplib.Channel | null = null;

  constructor(
    @Optional() @Inject(OUTBOX_STORAGE) private readonly outboxStorage?: OutboxStorage,
  ) {}

  async onModuleInit(): Promise<void> {
    const url = process.env.RABBITMQ_URL ?? 'amqp://localhost:5672';
    try {
      this.connection = await amqplib.connect(url);
      this.channel = await this.connection.createChannel();

      // Configure dead-letter exchange and queue for failed messages
      await this.channel.assertExchange('dlx', 'direct', { durable: true });
      await this.channel.assertQueue('dlq', { durable: true });
      await this.channel.bindQueue('dlq', 'dlx', 'dead-letter');

      this.logger.log('RabbitMQ publisher connected');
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
   * Publish a single event directly to an exchange.
   */
  async publish(
    exchange: string,
    routingKey: string,
    event: { id: string; type: string; data: unknown; correlationId?: string; branchId?: string | null },
    options?: { delayMs?: number; expiration?: string },
  ): Promise<void> {
    if (!this.channel) {
      throw new Error('RabbitMQ channel not initialized');
    }

    await this.channel.assertExchange(exchange, 'topic', { durable: true });

    const message = Buffer.from(
      JSON.stringify({
        id: event.id,
        type: event.type,
        data: event.data,
        correlationId: event.correlationId,
        branchId: event.branchId,
        timestamp: new Date().toISOString(),
      }),
    );

    const publishOptions: amqplib.Options.Publish = {
      persistent: true,
      ...(options?.expiration ? { expiration: options.expiration } : {}),
      ...(options?.delayMs ? { headers: { 'x-delay': options.delayMs } } : {}),
    };

    this.channel.publish(exchange, routingKey, message, publishOptions);
    this.logger.debug(`Published event ${event.id} to ${exchange}:${routingKey}`);
  }

  /**
   * Publish all unprocessed outbox entries.
   * Called periodically by the outbox processor.
   */
  async publishPendingOutbox(exchange: string): Promise<void> {
    if (!this.outboxStorage) {
      this.logger.warn('No OUTBOX_STORAGE bound; skipping outbox drain');
      return;
    }
    const entries = await this.outboxStorage.getUnprocessed(50);

    for (const entry of entries) {
      try {
        await this.publish(exchange, entry.eventType, {
          id: entry.id,
          type: entry.eventType,
          data: entry.payload,
          correlationId: entry.correlationId,
          branchId: entry.branchId,
        });

        await this.outboxStorage.markProcessed(entry.id);
        this.logger.debug(`Published outbox entry ${entry.id}`);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        await this.outboxStorage.incrementRetry(entry.id, message);
        this.logger.error(`Failed to publish outbox entry ${entry.id}: ${message}`);

        // If too many retries, send to dead-letter queue
        if (entry.retryCount >= 3) {
          this.logger.warn(`Outbox entry ${entry.id} moved to dead-letter queue`);
          await this.publishToDeadLetter(entry, message);
        }
      }
    }
  }

  private async publishToDeadLetter(entry: OutboxEntry, errorMessage: string): Promise<void> {
    if (!this.channel) return;
    await this.channel.publish(
      'dlx',
      'dead-letter',
      Buffer.from(
        JSON.stringify({
          ...(entry.payload as Record<string, unknown>),
          _failedAt: new Date().toISOString(),
          _error: errorMessage,
          _outboxId: entry.id,
        }),
      ),
      { persistent: true },
    );
  }
}