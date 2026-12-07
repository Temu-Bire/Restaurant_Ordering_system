import { OutboxEntry } from './outbox-storage.js';
import { InboxEntry } from './inbox-storage.js';

/**
 * Domain event shape used internally by the in-memory bus.
 */
export interface DomainEvent {
  id: string;
  type: string;
  version: number;
  occurredAt: string;
  correlationId: string;
  branchId: string | null;
  data: unknown;
}

/**
 * In-Memory Event Bus.
 * Used for service unit tests instead of RabbitMQ.
 * Stores events in memory and supports subscription/publishing.
 */
export class InMemoryBus {
  subscribers: Map<string, Array<(event: DomainEvent) => void>>;
  publishedEvents: DomainEvent[];
  outboxEntries: OutboxEntry[];
  inboxEntries: InboxEntry[];

  constructor() {
    this.subscribers = new Map();
    this.publishedEvents = [];
    this.outboxEntries = [];
    this.inboxEntries = [];
  }

  /**
   * Subscribe to an event type.
   */
  subscribe(eventType: string, handler: (event: DomainEvent) => void): void {
    if (!this.subscribers.has(eventType)) {
      this.subscribers.set(eventType, []);
    }
    this.subscribers.get(eventType)!.push(handler);
  }

  /**
   * Publish an event to all subscribers of that type.
   */
  publish(event: DomainEvent): void {
    this.publishedEvents.push(event);
    const handlers = this.subscribers.get(event.type) ?? [];
    for (const handler of handlers) {
      handler(event);
    }
  }

  /**
   * Get all published events for assertions in tests.
   */
  getPublishedEvents(): DomainEvent[] {
    return [...this.publishedEvents];
  }

  /**
   * Clear all state. Use between tests.
   */
  clear(): void {
    this.subscribers.clear();
    this.publishedEvents = [];
    this.outboxEntries = [];
    this.inboxEntries = [];
  }

  // Outbox storage implementation (in-memory)
  async save(entry: Omit<OutboxEntry, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const id = `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
    const now = new Date();
    this.outboxEntries.push({ ...entry, id, createdAt: now, updatedAt: now } as OutboxEntry);
    return id;
  }

  async markProcessed(
    idOrEntry:
      | string
      | { eventId: string; eventType: string; consumerService: string },
  ): Promise<void> {
    if (typeof idOrEntry !== 'string') {
      await this.markInboxProcessed(idOrEntry);
      return;
    }
    for (let i = 0; i < this.outboxEntries.length; i++) {
      if (this.outboxEntries[i].id === idOrEntry) {
        this.outboxEntries[i].processed = true;
        this.outboxEntries[i].processedAt = new Date();
        this.outboxEntries[i].updatedAt = new Date();
        return;
      }
    }
  }

  async markFailed(id: string, errorMessage: string): Promise<void> {
    for (let i = 0; i < this.outboxEntries.length; i++) {
      if (this.outboxEntries[i].id === id) {
        this.outboxEntries[i].errorMessage = errorMessage;
        this.outboxEntries[i].updatedAt = new Date();
        return;
      }
    }
  }

  async getUnprocessed(limit = 100): Promise<OutboxEntry[]> {
    return this.outboxEntries
      .filter((e) => !e.processed)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .slice(0, limit);
  }

  async incrementRetry(id: string, errorMessage: string): Promise<void> {
    for (let i = 0; i < this.outboxEntries.length; i++) {
      if (this.outboxEntries[i].id === id) {
        this.outboxEntries[i].retryCount += 1;
        this.outboxEntries[i].errorMessage = errorMessage;
        this.outboxEntries[i].updatedAt = new Date();
        return;
      }
    }
  }

  // Inbox storage implementation (in-memory)
  async isDuplicate(eventId: string): Promise<boolean> {
    return this.inboxEntries.some((e) => e.eventId === eventId);
  }

  async markInboxProcessed(entry: {
    eventId: string;
    eventType: string;
    consumerService: string;
  }): Promise<void> {
    this.inboxEntries.push({
      id: `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
      eventId: entry.eventId,
      eventType: entry.eventType,
      consumerService: entry.consumerService,
      processedAt: new Date(),
      createdAt: new Date(),
    } as InboxEntry);
  }
}