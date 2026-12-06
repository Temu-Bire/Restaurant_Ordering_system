var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var RabbitMqPublisher_1;
import { Injectable, Logger } from '@nestjs/common';
import * as amqplib from 'amqplib';
let RabbitMqPublisher = RabbitMqPublisher_1 = class RabbitMqPublisher {
    outboxStorage;
    logger = new Logger(RabbitMqPublisher_1.name);
    connection = null;
    channel = null;
    constructor(outboxStorage) {
        this.outboxStorage = outboxStorage;
    }
    async onModuleInit() {
        const url = process.env.RABBITMQ_URL ?? 'amqp://localhost:5672';
        try {
            this.connection = await amqplib.connect(url);
            this.channel = await this.connection.createChannel();
            await this.channel.assertExchange('dlx', 'direct', { durable: true });
            await this.channel.assertQueue('dlq', { durable: true });
            await this.channel.bindQueue('dlq', 'dlx', 'dead-letter');
            this.logger.log('RabbitMQ publisher connected');
        }
        catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            this.logger.error(`Failed to connect to RabbitMQ: ${message}`);
        }
    }
    async onModuleDestroy() {
        try {
            await this.channel?.close();
            await this.connection?.close();
        }
        catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            this.logger.error(`Error closing RabbitMQ connection: ${message}`);
        }
    }
    async publish(exchange, routingKey, event, options) {
        if (!this.channel) {
            throw new Error('RabbitMQ channel not initialized');
        }
        await this.channel.assertExchange(exchange, 'topic', { durable: true });
        const message = Buffer.from(JSON.stringify({
            id: event.id,
            type: event.type,
            data: event.data,
            correlationId: event.correlationId,
            branchId: event.branchId,
            timestamp: new Date().toISOString(),
        }));
        const publishOptions = {
            persistent: true,
            ...(options?.expiration ? { expiration: options.expiration } : {}),
            ...(options?.delayMs ? { headers: { 'x-delay': options.delayMs } } : {}),
        };
        this.channel.publish(exchange, routingKey, message, publishOptions);
        this.logger.debug(`Published event ${event.id} to ${exchange}:${routingKey}`);
    }
    async publishPendingOutbox(exchange) {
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
            }
            catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                await this.outboxStorage.incrementRetry(entry.id, message);
                this.logger.error(`Failed to publish outbox entry ${entry.id}: ${message}`);
                if (entry.retryCount >= 3) {
                    this.logger.warn(`Outbox entry ${entry.id} moved to dead-letter queue`);
                    await this.publishToDeadLetter(entry, message);
                }
            }
        }
    }
    async publishToDeadLetter(entry, errorMessage) {
        if (!this.channel)
            return;
        await this.channel.publish('dlx', 'dead-letter', Buffer.from(JSON.stringify({
            ...entry.payload,
            _failedAt: new Date().toISOString(),
            _error: errorMessage,
            _outboxId: entry.id,
        })), { persistent: true });
    }
};
RabbitMqPublisher = RabbitMqPublisher_1 = __decorate([
    Injectable()
], RabbitMqPublisher);
export { RabbitMqPublisher };
//# sourceMappingURL=rabbitmq-publisher.js.map