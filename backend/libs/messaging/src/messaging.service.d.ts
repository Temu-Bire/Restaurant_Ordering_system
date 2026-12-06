import { RabbitMqPublisher } from './rabbitmq-publisher.js';
import { RabbitMqConsumer } from './rabbitmq-consumer.js';
import { TransactionalOutbox } from './transactional-outbox.js';
export declare class MessagingService {
    private readonly publisher;
    private readonly consumer;
    private readonly outbox;
    private readonly logger;
    constructor(publisher: RabbitMqPublisher, consumer: RabbitMqConsumer, outbox: TransactionalOutbox);
    publish(exchange: string, routingKey: string, event: {
        id: string;
        type: string;
        data: unknown;
        correlationId?: string;
        branchId?: string | null;
    }, options?: {
        delayMs?: number;
        expiration?: string;
    }): Promise<void>;
    subscribe(exchange: string, queue: string, routingKey: string, handler: (event: {
        id: string;
        type: string;
        data: unknown;
        correlationId: string;
        branchId: string | null;
    }, ctx: {
        consumerService: string;
    }) => Promise<void>, consumerService: string): Promise<void>;
    saveToOutbox(event: {
        id?: string;
        type: string;
        version: number;
        data: unknown;
        occurredAt: string;
        correlationId: string;
        branchId: string | null;
    }, tx?: unknown): Promise<string>;
    publishPendingOutbox(exchange: string): Promise<void>;
}
