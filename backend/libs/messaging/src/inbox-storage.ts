/**
 * Inbox Storage Interface.
 * Provides duplicate protection for event consumers.
 * Each service implements this using its own Prisma client and database.
 */
export const INBOX_STORAGE = Symbol('INBOX_STORAGE');

export interface InboxEntry {
  id: string;
  eventId: string;
  eventType: string;
  processedAt: Date;
  consumerService: string;
  createdAt: Date;
}

export interface InboxStorage {
  /**
   * Check if an event has already been processed.
   * Returns true if the eventId exists in the inbox (duplicate).
   */
  isDuplicate(eventId: string): Promise<boolean>;

  /**
   * Mark an event as processed in the inbox.
   * Should be called within the same transaction as the business logic
   * to guarantee exactly-once processing.
   */
  markProcessed(entry: {
    eventId: string;
    eventType: string;
    consumerService: string;
    tx?: unknown;
  }): Promise<void>;
}

/**
 * Example Prisma schema for inbox table.
 * Copy this into each service's prisma/schema.prisma:
 *
 * model Inbox {
 *   id            String   @id @default(uuid())
 *   eventId       String   @unique
 *   eventType     String
 *   processedAt   DateTime @default(now())
 *   consumerService String
 *   createdAt     DateTime @default(now())
 *
 *   @@index([eventId])
 *   @@index([eventType])
 *   @@index([consumerService])
 * }
 */