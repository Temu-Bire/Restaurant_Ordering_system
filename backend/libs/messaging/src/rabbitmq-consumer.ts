import { Inject, Injectable, Logger, OnModuleInit, OnModuleDestroy, Optional } from '@nestjs/common';
import * as amqplib from 'amqplib';
import { INBOX_STORAGE } from './inbox-storage.js';
import type { InboxStorage } from './inbox-storage.js';

/** Token used to inject a Prisma-like transaction client provider. */
export const TRANSACTION_CLIENT = Symbol('TRANSACTION_CLIENT');

/** Minimal structural type of a Prisma client (or interactive transaction client). */
export interface TransactionClientProvider {
  $transaction: (fn: (tx: unknown) => Promise<unknown>) => Promise<unknown>;
}

/** Envelope of a validated domain event. */
export interface ConsumerEventEnvelope {
  id: string;
  type: string;
  data: unknown;
  correlationId?: string;
}

/** Handler signature. Transaction-aware handlers may declare a third `tx` parameter. */
export type ConsumerHandler = (
  event: ConsumerEventEnvelope,
  ctx: { consumerService: string },
  tx?: unknown,
) => void | Promise<void>;

interface Subscription {
  exchange: string;
  queue: string;
  routingKey: string;
  handler: ConsumerHandler;
  consumerService: string;
}

/** Validates the parsed event structure. */
export function validateEvent(raw: unknown): ConsumerEventEnvelope {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Event payload must be a JSON object');
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || obj.id.length === 0) {
    throw new Error('Event payload missing valid id');
  }
  if (typeof obj.type !== 'string' || obj.type.length === 0) {
    throw new Error(`Event ${obj.id} missing valid type`);
  }
  if (obj.data === null || obj.data === undefined || typeof obj.data !== 'object') {
    throw new Error(`Event ${obj.id} missing valid data object`);
  }
  return {
    id: obj.id,
    type: obj.type,
    data: obj.data,
    correlationId: typeof obj.correlationId === 'string' ? obj.correlationId : undefined,
  };
}

/**
 * RabbitMQ Consumer.
 * Consumes events from RabbitMQ with inbox-based duplicate protection.
 * Supports manual acknowledgment and dead-lettering for poison messages.
 * Recreates connections, channels, exchanges, queues and bindings on reconnect.
 */
@Injectable()
export class RabbitMqConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMqConsumer.name);
  private connection: amqplib.ChannelModel | null = null;
  private channel: amqplib.Channel | null = null;
  private subscriptions = new Map<string, Subscription>();
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;
  private destroyed = false;

  constructor(
    @Optional() @Inject(INBOX_STORAGE) private readonly inboxStorage?: InboxStorage,
    @Optional() @Inject(TRANSACTION_CLIENT) private readonly transactionClient?: TransactionClientProvider,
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
      this.reconnectAttempts = 0;
      this.logger.log('RabbitMQ consumer connected');
      for (const sub of this.subscriptions.values()) {
        try {
          await this.setupSubscription(sub);
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          this.logger.error(`Failed to resubscribe ${sub.queue}: ${message}`);
        }
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Failed to connect to RabbitMQ: ${message}`);
      this.scheduleReconnect();
    }
  }

  /**
   * Subscribe to an event type with a handler.
   * Uses inbox storage for duplicate protection.
   * The handler receives the event data and correlation context.
   * Transaction-aware handlers may declare a third `tx` parameter; when a
   * transaction client provider is injected, the handler and the inbox
   * `markProcessed` call run inside the same database transaction.
   */
  async subscribe(
    exchange: string,
    queue: string,
    routingKey: string,
    handler: ConsumerHandler,
    consumerService: string,
  ): Promise<void> {
    if (!this.inboxStorage) {
      throw new Error('No INBOX_STORAGE bound; cannot subscribe with duplicate protection');
    }
    const sub: Subscription = { exchange, queue, routingKey, handler, consumerService };
    this.subscriptions.set(queue, sub);
    if (!this.channel) {
      // Will be (re)applied once a channel is available.
      return;
    }
    await this.setupSubscription(sub);
  }

  private async setupSubscription(sub: Subscription): Promise<void> {
    const channel = this.channel;
    if (!channel) throw new Error('RabbitMQ channel not initialized');

    await channel.assertExchange(sub.exchange, 'topic', { durable: true });
    await channel.assertQueue(sub.queue, {
      durable: true,
      arguments: { 'x-dead-letter-exchange': 'dlx' },
    });
    await channel.bindQueue(sub.queue, sub.exchange, sub.routingKey);

    // Retry queue: messages are delayed by a TTL and then dead-lettered back
    // to the original exchange/routing key, giving consumers bounded retries
    // before the poison message reaches the DLQ.
    await channel.assertQueue(`${sub.queue}.retry`, {
      durable: true,
      arguments: {
        'x-message-ttl': Number(process.env.CONSUMER_RETRY_TTL_MS ?? 5_000),
        'x-dead-letter-exchange': sub.exchange,
        'x-dead-letter-routing-key': sub.routingKey,
      },
    });

    await channel.prefetch(10);

    await channel.consume(
      sub.queue,
      async (msg) => {
        if (!msg) return;
        await this.handleMessage(sub, msg);
      },
      { noAck: false },
    );
  }

  private async handleMessage(sub: Subscription, msg: amqplib.Message): Promise<void> {
    const channel = this.channel;
    if (!channel) {
      return;
    }

    let raw: unknown;
    try {
      raw = JSON.parse(msg.content.toString());
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Failed to parse event: ${message}`);
      await channel.ack(msg);
      return;
    }

    let event: ConsumerEventEnvelope;
    try {
      event = validateEvent(raw);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Invalid event structure: ${message}`);
      await channel.ack(msg);
      return;
    }

    // Duplicate protection via inbox
    const isDup = await this.inboxStorage!.isDuplicate(event.id);
    if (isDup) {
      this.logger.debug(`Duplicate event ${event.id}, skipping`);
      await channel.ack(msg);
      return;
    }

    try {
      if (this.transactionClient) {
        // Business logic and the Inbox markProcessed run in the same
        // database transaction (where they belong to the same database).
        await this.transactionClient.$transaction(async (tx) => {
          await sub.handler(
            event,
            { consumerService: sub.consumerService },
            tx,
          );
          await this.inboxStorage!.markProcessed({
            eventId: event.id,
            eventType: event.type,
            consumerService: sub.consumerService,
            tx,
          });
        });
      } else {
        await sub.handler(event, { consumerService: sub.consumerService });
        await this.inboxStorage!.markProcessed({
          eventId: event.id,
          eventType: event.type,
          consumerService: sub.consumerService,
        });
      }
      await channel.ack(msg);
      this.logger.debug(`Processed event ${event.id}`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Handler failed for event ${event.id}: ${message}`);

      const headers = (msg.properties?.headers ?? {}) as Record<string, unknown>;
      const retryCount = Number(headers['x-retry-count'] ?? 0);
      const maxRetries = Number(process.env.CONSUMER_MAX_RETRIES ?? 5);

      if (retryCount < maxRetries) {
        if (channel) {
          channel.publish('', `${sub.queue}.retry`, msg.content, {
            persistent: true,
            headers: { ...headers, 'x-retry-count': retryCount + 1 },
          });
          await channel.ack(msg);
        }
        this.logger.warn(
          `Scheduled retry ${retryCount + 1}/${maxRetries} for event ${event.id}`,
        );
        return;
      }

      this.logger.error(`Event ${event.id} exhausted retries; dead-lettering`);
      // Nack without requeue: the queue's dead-letter exchange routes
      // the message to the dead-letter queue.
      await channel.nack(msg, false, false);
    }
  }
}
