export interface InboxEntry {
    id: string;
    eventId: string;
    eventType: string;
    processedAt: Date;
    consumerService: string;
    createdAt: Date;
}
export interface InboxStorage {
    isDuplicate(eventId: string): Promise<boolean>;
    markProcessed(entry: {
        eventId: string;
        eventType: string;
        consumerService: string;
        tx?: unknown;
    }): Promise<void>;
}
