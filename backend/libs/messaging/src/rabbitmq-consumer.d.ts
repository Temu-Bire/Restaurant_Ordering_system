import { OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { InboxStorage } from './inbox-storage.js';
export declare class RabbitMqConsumer implements OnModuleInit, OnModuleDestroy {
    private readonly inboxStorage;
    private readonly logger;
    private connection;
    private channel;
    constructor(inboxStorage: InboxStorage);
    onModuleInit(): Promise<void>;
    onModuleDestroy(): Promise<void>;
    subscribe(exchange: string, queue: string, routingKey: string, handler: (event: {
        id: string;
        type: string;
        data: unknown;
        correlationId: string;
        branchId: string | null;
    }, ctx: {
        consumerService: string;
    }) => Promise<void>, consumerService: string): Promise<void>;
}
