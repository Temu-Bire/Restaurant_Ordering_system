import { OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { OutboxStorage } from './outbox-storage.js';
export declare class RabbitMqPublisher implements OnModuleInit, OnModuleDestroy {
    private readonly outboxStorage;
    private readonly logger;
    private connection;
    private channel;
    constructor(outboxStorage: OutboxStorage);
    onModuleInit(): Promise<void>;
    onModuleDestroy(): Promise<void>;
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
    publishPendingOutbox(exchange: string): Promise<void>;
    private publishToDeadLetter;
}
