import { OutboxStorage } from './outbox-storage.js';
import { DomainEvent } from '@app/contracts';
export declare class TransactionalOutbox {
    private readonly outboxStorage;
    private readonly logger;
    constructor(outboxStorage: OutboxStorage);
    save<T>(event: Omit<DomainEvent<T>, 'id'> & {
        id?: string;
    }, tx?: unknown): Promise<string>;
}
