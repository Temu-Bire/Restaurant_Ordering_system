import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  OutboxStorage,
  OutboxEntry,
} from '@app/messaging/outbox-storage.js';

/**
 * Prisma-based OutboxStorage implementation for Notification Service.
 * Saves outbox entries to the Notification Service's own Outbox table.
 */
@Injectable()
export class NotificationOutboxStorage implements OutboxStorage {
  private readonly logger = new Logger(NotificationOutboxStorage.name);

  constructor(private readonly prisma: PrismaService) {}

  async save(
    entry: Omit<OutboxEntry, 'id' | 'createdAt' | 'updatedAt'>,
    tx?: unknown,
  ): Promise<string> {
    const client = (tx as any) ?? this.prisma;
    const outbox = await client.outbox.create({
      data: {
        aggregateId: entry.aggregateId,
        aggregateType: entry.aggregateType,
        eventType: entry.eventType,
        eventVersion: entry.eventVersion,
        payload: entry.payload,
        occurredAt: entry.occurredAt,
        correlationId: entry.correlationId,
        branchId: entry.branchId,
        processed: entry.processed,
        retryCount: entry.retryCount,
        errorMessage: entry.errorMessage,
      },
    });
    return outbox.id;
  }

  async markProcessed(id: string, tx?: unknown): Promise<void> {
    const client = (tx as any) ?? this.prisma;
    await client.outbox.update({
      where: { id },
      data: {
        processed: true,
        processedAt: new Date(),
        updatedAt: new Date(),
      },
    });
  }

  async markFailed(
    id: string,
    errorMessage: string,
    tx?: unknown,
  ): Promise<void> {
    const client = (tx as any) ?? this.prisma;
    await client.outbox.update({
      where: { id },
      data: {
        errorMessage,
        updatedAt: new Date(),
      },
    });
  }

  async getUnprocessed(limit = 100): Promise<OutboxEntry[]> {
    const entries = await this.prisma.outbox.findMany({
      where: { processed: false },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
    return entries.map((e) => ({
      id: e.id,
      aggregateId: e.aggregateId,
      aggregateType: e.aggregateType,
      eventType: e.eventType,
      eventVersion: e.eventVersion,
      payload: e.payload as unknown,
      occurredAt: e.occurredAt,
      correlationId: e.correlationId,
      branchId: e.branchId,
      processed: e.processed,
      processedAt: e.processedAt ?? undefined,
      retryCount: e.retryCount,
      errorMessage: e.errorMessage ?? undefined,
      createdAt: e.createdAt,
      updatedAt: e.updatedAt,
    }));
  }

  async incrementRetry(
    id: string,
    errorMessage: string,
  ): Promise<void> {
    await this.prisma.outbox.update({
      where: { id },
      data: {
        retryCount: { increment: 1 },
        errorMessage,
        updatedAt: new Date(),
      },
    });
  }
}