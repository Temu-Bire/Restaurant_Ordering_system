import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { InboxStorage, InboxEntry } from '@app/messaging/inbox-storage.js';

/**
 * Prisma-based InboxStorage implementation for Identity Service.
 * Provides duplicate protection for event consumers.
 */
@Injectable()
export class IdentityInboxStorage implements InboxStorage {
  private readonly logger = new Logger(IdentityInboxStorage.name);

  constructor(private readonly prisma: PrismaService) {}

  async isDuplicate(eventId: string): Promise<boolean> {
    const existing = await this.prisma.inbox.findUnique({
      where: { eventId },
    });
    return !!existing;
  }

  async markProcessed(entry: {
    eventId: string;
    eventType: string;
    consumerService: string;
    tx?: unknown;
  }): Promise<void> {
    const client = entry.tx as any ?? this.prisma;
    await client.inbox.create({
      data: {
        eventId: entry.eventId,
        eventType: entry.eventType,
        consumerService: entry.consumerService,
        processedAt: new Date(),
      },
    });
  }
}