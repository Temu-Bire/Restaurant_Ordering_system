export interface OutboxEntry {
    id: string;
    aggregateId: string;
    aggregateType: string;
    eventType: string;
    eventVersion: number;
    payload: unknown;
    occurredAt: Date;
    correlationId: string;
    branchId: string | null;
    processed: boolean;
    processedAt?: Date;
    retryCount: number;
    errorMessage?: string;
    createdAt: Date;
    updatedAt: Date;
}
export interface OutboxStorage {
    save(entry: Omit<OutboxEntry, 'id' | 'createdAt' | 'updatedAt'>, tx?: unknown): Promise<string>;
    markProcessed(id: string, tx?: unknown): Promise<void>;
    markFailed(id: string, errorMessage: string, tx?: unknown): Promise<void>;
    getUnprocessed(limit?: number): Promise<OutboxEntry[]>;
    incrementRetry(id: string, errorMessage: string): Promise<void>;
}
