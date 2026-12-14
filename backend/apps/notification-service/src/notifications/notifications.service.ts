import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { EmailService } from '../email/email.service.js';
import {
  NotificationGateway,
  type LiveNotification,
} from '../gateway/notification.gateway.js';

export interface NotificationDraft {
  userId: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  email?: boolean;
}

export interface RoleBroadcast {
  roles: string[];
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface NotificationListResult {
  items: Array<{
    id: string;
    type: string;
    title: string;
    body: string;
    data: unknown;
    read: boolean;
    readAt: string | null;
    createdAt: string;
  }>;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  unreadCount: number;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: NotificationGateway,
    private readonly email: EmailService,
  ) {}

  async create(draft: NotificationDraft): Promise<void> {
    const notification = await this.prisma.$transaction(async (tx) => {
      const created = await tx.notification.create({
        data: {
          userId: draft.userId,
          type: draft.type,
          title: draft.title,
          body: draft.body,
          data: draft.data as any,
        },
      });

      await tx.notificationDelivery.create({
        data: {
          notificationId: created.id,
          channel: 'IN_APP',
          status: 'SENT',
          sentAt: new Date(),
        },
      });

      await tx.notificationDelivery.create({
        data: {
          notificationId: created.id,
          channel: 'SOCKET',
          status: 'PENDING',
        },
      });

      if (draft.email) {
        await tx.notificationDelivery.create({
          data: {
            notificationId: created.id,
            channel: 'EMAIL',
            status: 'PENDING',
          },
        });
      }

      return created;
    });

    const live: LiveNotification = {
      id: notification.id,
      type: notification.type,
      title: notification.title,
      body: notification.body,
      data: notification.data ?? undefined,
      createdAt: notification.createdAt.toISOString(),
    };

    this.gateway.emitToUser(draft.userId, 'notification', live);

    await this.prisma.notificationDelivery.updateMany({
      where: { notificationId: notification.id, channel: 'SOCKET' },
      data: { status: 'SENT', sentAt: new Date() },
    });

    if (draft.email) {
      const emailDelivery = await this.prisma.notificationDelivery.findFirst({
        where: { notificationId: notification.id, channel: 'EMAIL' },
        select: { id: true },
      });
      if (emailDelivery) {
        void this.email.deliver(emailDelivery.id).catch((err: unknown) => {
          this.logger.warn(
            `Email delivery dispatch failed: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        });
      }
    }
  }

  broadcast(broadcast: RoleBroadcast): void {
    if (broadcast.roles.length === 0) return;

    const live: LiveNotification = {
      id: randomUUID(),
      type: broadcast.type,
      title: broadcast.title,
      body: broadcast.body,
      data: broadcast.data,
      createdAt: new Date().toISOString(),
    };

    this.gateway.emitToRoles(broadcast.roles, 'notification', live);
  }

  async list(
    userId: string,
    query: { page?: number; limit?: number; unreadOnly?: boolean },
  ): Promise<NotificationListResult> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = {
      userId,
      ...(query.unreadOnly ? { readAt: null } : {}),
    };

    const [items, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);

    return {
      items: items.map((notification) => ({
        id: notification.id,
        type: notification.type,
        title: notification.title,
        body: notification.body,
        data: notification.data,
        read: notification.readAt !== null,
        readAt: notification.readAt?.toISOString() ?? null,
        createdAt: notification.createdAt.toISOString(),
      })),
      total,
      page,
      pageSize: limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      unreadCount,
    };
  }

  async unreadCount(userId: string): Promise<{ unreadCount: number }> {
    const unreadCount = await this.prisma.notification.count({
      where: { userId, readAt: null },
    });
    return { unreadCount };
  }

  async markRead(userId: string, id: string): Promise<{ updated: number }> {
    const result = await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: result.count };
  }

  async markAllRead(userId: string): Promise<{ updated: number }> {
    const result = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: result.count };
  }
}
