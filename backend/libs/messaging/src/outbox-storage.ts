/**
 * Outbox Storage Interface.
 * Each service implements this using its own Prisma client and database.
 * libs/messaging does NOT depend on any service's Prisma client.
 */
export const OUTBOX_STORAGE = Symbol('OUTBOX_STORAGE');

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
  processedAt?: Date | null;
  retryCount: number;
  errorMessage?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface OutboxStorage {
  /**
   * Save an outbox entry within a transaction.
   * The entry should be saved in the same transaction as the business data
   * to guarantee atomicity (transactional outbox pattern).
   */
  save(entry: Omit<OutboxEntry, 'id' | 'createdAt' | 'updatedAt'>, tx?: unknown): Promise<string>;

  /**
   * Mark an outbox entry as processed.
   */
  markProcessed(id: string, tx?: unknown): Promise<void>;

  /**
   * Mark an outbox entry as failed with an error message.
   */
  markFailed(id: string, errorMessage: string, tx?: unknown): Promise<void>;

  /**
   * Get unprocessed outbox entries, ordered by creation time.
   * Used by the outbox publisher to dispatch pending events.
   */
  getUnprocessed(limit?: number): Promise<OutboxEntry[]>;

  /**
   * Increment retry count for a failed entry.
   */
  incrementRetry(id: string, errorMessage: string): Promise<void>;
}

/**
 * Example Prisma schema for outbox table.
 * Copy this into each service's prisma/schema.prisma:
 *
 * model Outbox {
 *   id            String    @id @default(uuid())
 *   aggregateId   String
 *   aggregateType String
 *   eventType     String
 *   eventVersion  Int       @default(1)
 *   payload       Json
 *   occurredAt    DateTime  @default(now())
 *   correlationId String
 *   branchId      String?
 *   processed     Boolean   @default(false)
 *   processedAt   DateTime?
 *   retryCount    Int       @default(0)
 *   errorMessage  String?
 *   createdAt     DateTime  @default(now())
 *   updatedAt     DateTime  @updatedAt
 *
 *   @@index([processed, createdAt])
 *   @@index([eventType])
 *   @@index([correlationId])
 *   @@index([branchId])
 * }
 */