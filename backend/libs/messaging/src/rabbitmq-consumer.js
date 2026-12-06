var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var RabbitMqConsumer_1;
import { Injectable, Logger } from '@nestjs/common';
import * as amqplib from 'amqplib';
let RabbitMqConsumer = RabbitMqConsumer_1 = class RabbitMqConsumer {
    inboxStorage;
    logger = new Logger(RabbitMqConsumer_1.name);
    connection = null;
    channel = null;
    constructor(inboxStorage) {
        this.inboxStorage = inboxStorage;
    }
    async onModuleInit() {
        const url = process.env.RABBITMQ_URL ?? 'amqp://localhost:5672';
        try {
            this.connection = await amqplib.connect(url);
            this.channel = await this.connection.createChannel();
            this.logger.log('RabbitMQ consumer connected');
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
    async subscribe(exchange, queue, routingKey, handler, consumerService) {
        if (!this.channel) {
            throw new Error('RabbitMQ channel not initialized');
        }
        await this.channel.assertExchange(exchange, 'topic', { durable: true });
        await this.channel.assertQueue(queue, { durable: true });
        await this.channel.bindQueue(queue, exchange, routingKey);
        await this.channel.prefetch(10);
        this.channel.consume(queue, async (msg) => {
            if (!msg)
                return;
            let event;
            try {
                event = JSON.parse(msg.content.toString());
            }
            catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                this.logger.error(`Failed to parse event: ${message}`);
                this.channel?.ack(msg);
                return;
            }
            const isDup = await this.inboxStorage.isDuplicate(event.id);
            if (isDup) {
                this.logger.debug(`Duplicate event ${event.id}, skipping`);
                this.channel?.ack(msg);
                return;
            }
            try {
                await handler({
                    id: event.id,
                    type: event.type,
                    data: event.data,
                    correlationId: event.correlationId,
                    branchId: event.branchId,
                }, { consumerService });
                await this.inboxStorage.markProcessed({
                    eventId: event.id,
                    eventType: event.type,
                    consumerService,
                });
                this.channel?.ack(msg);
                this.logger.debug(`Processed event ${event.id}`);
            }
            catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                this.logger.error(`Handler failed for event ${event.id}: ${message}`);
                this.channel?.nack(msg, false, false);
            }
        }, { noAck: false });
    }
};
RabbitMqConsumer = RabbitMqConsumer_1 = __decorate([
    Injectable()
], RabbitMqConsumer);
export { RabbitMqConsumer };
//# sourceMappingURL=rabbitmq-consumer.js.map