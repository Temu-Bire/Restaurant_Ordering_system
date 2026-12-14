import { Inject, Injectable, Logger, OnModuleInit, OnModuleDestroy, Optional } from '@nestjs/common';
import * as amqplib from 'amqplib';
import { OUTBOX_STORAGE } from './outbox-storage.js';
import type { OutboxStorage, OutboxEntry } from './outbox-storage.js';

const DLQX = 'dlx';
const DLQ = 'dlq';
const DL_BOUND_KEY = 'dead-letter';

/**
 * RabbitMQ Publisher.
 * Reads unprocessed entries from the outbox and publishes them to RabbitMQ.
 * Supports retries with delay and dead-letter queue for failed messages.
 * Recreates the connection, channel and dead-letter topology on reconnect.
 */
@Injectable()
export class RabbitMqPublisher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMqPublisher.name);
  private connection: amqplib.ChannelModel | null = null;
  private channel: amqplib.Channel | null = null;
  private confirmModeEnabled = false;
  private dlqSent = new Set<string>();
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;
  private destroyed = false;

  constructor(
    @Optional() @Inject(OUTBOX_STORAGE) private readonly outboxStorage?: OutboxStorage,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.connect();
  }

  async onModuleDestroy(): Promise<void> {
    this.destroyed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    try {
      await this.channel?.close();
    } catch {
      // ignore close errors during shutdown
    }
    try {
      await this.connection?.close();
    } catch {
      // ignore close errors during shutdown
    }
  }

  private scheduleReconnect(): void {
    if (this.destroyed || this.reconnectTimer) return;
    const delay = Math.min(1000 * 2 ** this.reconnectAttempts, 30000);
    this.reconnectAttempts++;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, delay);
  }

  private handleConnectionClose(): void {
    this.logger.warn('RabbitMQ connection closed; scheduling reconnect');
    this.scheduleReconnect();
  }

  private async connect(): Promise<void> {
    if (this.channel) return;
    const url = process.env.RABBITMQ_URL ?? 'amqp://localhost:5672';
    try {
      this.connection = await amqplib.connect(url);
      this.connection.on('close', () => this.handleConnectionClose());
      this.connection.on('error', (err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.error(`RabbitMQ connection error: ${message}`);
      });
      this.channel = await this.connection.createChannel();
      await this.setupDeadLetterTopology();
      this.reconnectAttempts = 0;
      this.logger.log('RabbitMQ publisher connected');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Failed to connect to RabbitMQ: ${message}`);
      this.scheduleReconnect();
    }
  }

  private async setupDeadLetterTopology(): Promise<void> {
    if (!this.channel) return;
    await this.channel.assertExchange(DLQX, 'direct', { durable: true });
    await this.channel.assertQueue(DLQ, { durable: true });
    await this.channel.bindQueue(DLQ, DLQX, DL_BOUND_KEY);
  }

  /**
   * Publish a single event directly to an exchange.
   * Resolves only after the broker confirms the message (when confirm mode
   * is available), so callers never mistake a rejected publish for success.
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
    if (!this.channel) {
      throw new Error('RabbitMQ channel not initialized');
    }

    await this.channel.assertExchange(exchange, 'topic', { durable: true });

    const message = Buffer.from(
      JSON.stringify({
        id: event.id,
        type: event.type,
        version: event.version ?? 1,
        occurredAt: event.occurredAt ?? new Date().toISOString(),
        source: event.source ?? process.env.SERVICE_NAME ?? 'unknown',
        data: event.data,
        correlationId: event.correlationId,
      }),
    );

    const publishOptions: amqplib.Options.Publish = {
      persistent: true,
      ...(options?.expiration ? { expiration: options.expiration } : {}),
      ...(options?.delayMs ? { headers: { 'x-delay': options.delayMs } } : {}),
    };

    return new Promise<void>((resolve, reject) => {
      const channel = this.channel!;
      let settled = false;
      const done = (err?: Error) => {
        if (settled) return;
        settled = true;
        channel.removeListener('confirm', onConfirm);
        if (err) reject(err);
        else resolve();
      };
      const onConfirm = (envelope: { success: boolean; reason?: string }) => {
        if (!envelope.success) {
          done(new Error(`Publish confirm failed: ${envelope.reason ?? 'unknown'}`));
        } else {
          done();
        }
      };
      let ok = false;
      try {
        ok = channel.publish(exchange, routingKey, message, publishOptions);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        reject(new Error(`Publish failed: ${message}`));
        return;
      }
      if (!ok) {
        reject(new Error(`Publish rejected by broker for ${exchange}:${routingKey}`));
        return;
      }
      const maybeConfirm = channel as unknown as {
        confirmSelect?: () => void;
      };
      if (typeof maybeConfirm.confirmSelect === 'function' && !this.confirmModeEnabled) {
        this.confirmModeEnabled = true;
        maybeConfirm.confirmSelect();
      }
      if (this.confirmModeEnabled) {
        channel.on('confirm', onConfirm);
      } else {
        done();
      }
    });
  }

  /**
   * Publish all unprocessed outbox entries.
   * Called periodically by the outbox processor.
   * An entry is marked processed only after the broker accepted the publish.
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
          version: entry.eventVersion,
          occurredAt: entry.occurredAt.toISOString(),
          data: entry.payload,
          correlationId: entry.correlationId,
        });

        await this.outboxStorage.markProcessed(entry.id);
        this.logger.debug(`Published outbox entry ${entry.id}`);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        await this.outboxStorage.incrementRetry(entry.id, message);
        this.logger.error(`Failed to publish outbox entry ${entry.id}: ${message}`);

        // If too many retries, send to dead-letter queue (only once per entry)
        if (entry.retryCount >= 3 && !this.dlqSent.has(entry.id)) {
          this.dlqSent.add(entry.id);
          this.logger.warn(`Outbox entry ${entry.id} moved to dead-letter queue`);
          await this.publishToDeadLetter(entry, message);
        }
      }
    }
  }

  private async publishToDeadLetter(entry: OutboxEntry, errorMessage: string): Promise<void> {
    if (!this.channel) return;
    await this.channel.publish(
      DLQX,
      DL_BOUND_KEY,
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
