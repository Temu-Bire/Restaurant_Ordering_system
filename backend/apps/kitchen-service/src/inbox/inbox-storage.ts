import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { InboxStorage, InboxEntry } from '@app/messaging/inbox-storage.js';

/**
 * Prisma-based InboxStorage implementation for Kitchen Service.
 * Provides duplicate protection for event consumers.
 */
@Injectable()
export class KitchenInboxStorage implements InboxStorage {
  private readonly logger = new Logger(KitchenInboxStorage.name);

  constructor(private readonly prisma: PrismaService) {}

  async isDuplicate(eventId: string): Promise<boolean> {
    const entry = await this.prisma.inbox.findUnique({
      where: { eventId },
    });
    return !!entry;
  }

  async markProcessed(entry: {
    eventId: string;
    eventType: string;
    consumerService: string;
  }): Promise<void> {
    await this.prisma.inbox.create({
      data: {
        eventId: entry.eventId,
        eventType: entry.eventType,
        consumerService: entry.consumerService,
      },
    });
  }
}