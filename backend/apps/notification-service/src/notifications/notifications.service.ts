import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, NotificationType, NotificationChannel } from '@prisma/client-notification';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  CreateNotificationDto,
  NotificationQueryDto,
  UpdateNotificationPreferenceDto,
  NotificationResponse,
  NotificationPreferenceResponse,
} from './dto/notification.dto.js';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  private toResponse(notification: any): NotificationResponse {
    return {
      id: notification.id,
      recipientUserId: notification.recipientUserId,
      branchId: notification.branchId ?? undefined,
      title: notification.title,
      message: notification.message,
      type: notification.type,
      channel: notification.channel,
      status: notification.status,
      relatedEntityId: notification.relatedEntityId ?? undefined,
      relatedEntityType: notification.relatedEntityType ?? undefined,
      readAt: notification.readAt?.toISOString() ?? undefined,
      sentAt: notification.sentAt?.toISOString() ?? undefined,
      errorMessage: notification.errorMessage ?? undefined,
      createdAt: notification.createdAt.toISOString(),
      updatedAt: notification.updatedAt.toISOString(),
    };
  }

  private toPreferenceResponse(pref: any): NotificationPreferenceResponse {
    return {
      id: pref.id,
      userId: pref.userId,
      inAppEnabled: pref.inAppEnabled,
      emailEnabled: pref.emailEnabled,
      smsEnabled: pref.smsEnabled,
      pushEnabled: pref.pushEnabled,
      categories: pref.categories as Record<string, boolean>,
      createdAt: pref.createdAt.toISOString(),
      updatedAt: pref.updatedAt.toISOString(),
    };
  }

  // Notification CRUD
  async create(dto: CreateNotificationDto): Promise<NotificationResponse> {
    const notification = await this.prisma.notification.create({
      data: {
        recipientUserId: dto.recipientUserId,
        branchId: dto.branchId,
        title: dto.title,
        message: dto.message,
        type: dto.type,
        channel: dto.channel ?? 'IN_APP',
        status: 'PENDING',
        relatedEntityId: dto.relatedEntityId,
        relatedEntityType: dto.relatedEntityType,
      },
    });

    return this.toResponse(notification);
  }

  async createMultiple(notifications: CreateNotificationDto[]): Promise<NotificationResponse[]> {
    const results = await this.prisma.$transaction(
      notifications.map((dto) =>
        this.prisma.notification.create({
          data: {
            recipientUserId: dto.recipientUserId,
            branchId: dto.branchId,
            title: dto.title,
            message: dto.message,
            type: dto.type,
            channel: dto.channel ?? 'IN_APP',
            status: 'PENDING',
            relatedEntityId: dto.relatedEntityId,
            relatedEntityType: dto.relatedEntityType,
          },
        })
      )
    );
    return results.map(this.toResponse);
  }

  async findAll(userId: string, query: NotificationQueryDto): Promise<{ data: NotificationResponse[]; meta: any }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.NotificationWhereInput = {
      recipientUserId: userId,
    };

    if (query.type) where.type = query.type;
    if (query.status) where.status = query.status;
    if (query.channel) where.channel = query.channel;
    if (query.branchId) where.branchId = query.branchId;
    if (query.unreadOnly) where.readAt = null;

    const [notifications, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.notification.count({ where }),
    ]);

    return {
      data: notifications.map(this.toResponse),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string, userId: string): Promise<NotificationResponse | null> {
    const notification = await this.prisma.notification.findUnique({ where: { id } });
    if (!notification) return null;

    // Users can only access their own notifications
    if (notification.recipientUserId !== userId) {
      throw new ForbiddenException('You can only access your own notifications');
    }

    return this.toResponse(notification);
  }

  async markAsRead(id: string, userId: string): Promise<NotificationResponse> {
    const notification = await this.prisma.notification.findUnique({ where: { id } });
    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    if (notification.recipientUserId !== userId) {
      throw new ForbiddenException('You can only mark your own notifications as read');
    }

    if (notification.readAt) {
      return this.toResponse(notification); // Already read
    }

    const updated = await this.prisma.notification.update({
      where: { id },
      data: { readAt: new Date(), status: 'READ' },
    });

    return this.toResponse(updated);
  }

  async markAllAsRead(userId: string): Promise<{ count: number }> {
    const result = await this.prisma.notification.updateMany({
      where: { recipientUserId: userId, readAt: null },
      data: { readAt: new Date(), status: 'READ' },
    });

    return { count: result.count };
  }

  async getUnreadCount(userId: string): Promise<{ count: number }> {
    const count = await this.prisma.notification.count({
      where: { recipientUserId: userId, readAt: null },
    });
    return { count };
  }

  async delete(id: string, userId: string): Promise<void> {
    const notification = await this.prisma.notification.findUnique({ where: { id } });
    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    if (notification.recipientUserId !== userId) {
      throw new ForbiddenException('You can only delete your own notifications');
    }

    await this.prisma.notification.delete({ where: { id } });
  }

  // Notification Preferences
  async getPreferences(userId: string): Promise<NotificationPreferenceResponse> {
    let pref = await this.prisma.notificationPreference.findUnique({ where: { userId } });
    
    if (!pref) {
      // Create default preferences
      pref = await this.prisma.notificationPreference.create({
        data: {
          userId,
          inAppEnabled: true,
          emailEnabled: false,
          smsEnabled: false,
          pushEnabled: false,
          categories: {},
        },
      });
    }

    return this.toPreferenceResponse(pref);
  }

  async updatePreferences(userId: string, dto: UpdateNotificationPreferenceDto): Promise<NotificationPreferenceResponse> {
    const pref = await this.prisma.notificationPreference.upsert({
      where: { userId },
      create: {
        userId,
        inAppEnabled: dto.inAppEnabled ?? true,
        emailEnabled: dto.emailEnabled ?? false,
        smsEnabled: dto.smsEnabled ?? false,
        pushEnabled: dto.pushEnabled ?? false,
        categories: dto.categories ?? {},
      },
      update: {
        inAppEnabled: dto.inAppEnabled,
        emailEnabled: dto.emailEnabled,
        smsEnabled: dto.smsEnabled,
        pushEnabled: dto.pushEnabled,
        categories: dto.categories,
      },
    });

    return this.toPreferenceResponse(pref);
  }

  // Delivery status updates
  async markAsSent(id: string): Promise<void> {
    await this.prisma.notification.update({
      where: { id },
      data: { status: 'SENT', sentAt: new Date() },
    });
  }

  async markAsFailed(id: string, errorMessage: string): Promise<void> {
    await this.prisma.notification.update({
      where: { id },
      data: { 
        status: 'FAILED', 
        errorMessage,
        retryCount: { increment: 1 },
      },
    });
  }

  // Check if notification should be delivered based on preferences
  async shouldDeliver(userId: string, type: NotificationType, channel: NotificationChannel): Promise<boolean> {
    const pref = await this.prisma.notificationPreference.findUnique({ where: { userId } });
    if (!pref) return true; // Default: deliver

    // Check channel preference
    const channelEnabled = {
      [NotificationChannel.IN_APP]: pref.inAppEnabled,
      [NotificationChannel.EMAIL]: pref.emailEnabled,
      [NotificationChannel.SMS]: pref.smsEnabled,
      [NotificationChannel.PUSH]: pref.pushEnabled,
    }[channel];

    if (!channelEnabled) return false;

    // Check category preference
    const categories = pref.categories as Record<string, boolean>;
    if (categories[type] === false) return false;

    return true;
  }
}