import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Query,
  Body,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service.js';
import {
  CreateNotificationDto,
  NotificationQueryDto,
  UpdateNotificationPreferenceDto,
  NotificationResponse,
  NotificationPreferenceResponse,
} from './dto/notification.dto.js';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a notification (internal use)' })
  @ApiResponse({ status: 201, type: NotificationResponse })
  async create(@Body() dto: CreateNotificationDto): Promise<NotificationResponse> {
    return this.notificationsService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get paginated notifications for current user' })
  @ApiResponse({ status: 200, description: 'Paginated list of notifications' })
  async findAll(@Query('userId') userId: string, @Query() query: NotificationQueryDto): Promise<{ data: NotificationResponse[]; meta: any }> {
    return this.notificationsService.findAll(userId, query);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Get unread notification count' })
  @ApiResponse({ status: 200, description: 'Unread count' })
  async getUnreadCount(@Query('userId') userId: string): Promise<{ count: number }> {
    return this.notificationsService.getUnreadCount(userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get notification by ID' })
  @ApiResponse({ status: 200, type: NotificationResponse })
  @ApiResponse({ status: 404, description: 'Notification not found' })
  async findById(@Param('id') id: string, @Query('userId') userId: string): Promise<NotificationResponse | null> {
    return this.notificationsService.findById(id, userId);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark notification as read' })
  @ApiResponse({ status: 200, type: NotificationResponse })
  @ApiResponse({ status: 403, description: 'Not owner' })
  @ApiResponse({ status: 404, description: 'Notification not found' })
  async markAsRead(@Param('id') id: string, @Query('userId') userId: string): Promise<NotificationResponse> {
    return this.notificationsService.markAsRead(id, userId);
  }

  @Patch('mark-all-read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark all notifications as read' })
  @ApiResponse({ status: 200, description: 'Count of marked notifications' })
  async markAllAsRead(@Query('userId') userId: string): Promise<{ count: number }> {
    return this.notificationsService.markAllAsRead(userId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete notification' })
  @ApiResponse({ status: 204, description: 'Notification deleted' })
  @ApiResponse({ status: 403, description: 'Not owner' })
  @ApiResponse({ status: 404, description: 'Notification not found' })
  async delete(@Param('id') id: string, @Query('userId') userId: string): Promise<void> {
    return this.notificationsService.delete(id, userId);
  }

  // Preferences endpoints
  @Get('preferences')
  @ApiOperation({ summary: 'Get notification preferences' })
  @ApiResponse({ status: 200, type: NotificationPreferenceResponse })
  async getPreferences(@Query('userId') userId: string): Promise<NotificationPreferenceResponse> {
    return this.notificationsService.getPreferences(userId);
  }

  @Patch('preferences')
  @ApiOperation({ summary: 'Update notification preferences' })
  @ApiResponse({ status: 200, type: NotificationPreferenceResponse })
  async updatePreferences(@Query('userId') userId: string, @Body() dto: UpdateNotificationPreferenceDto): Promise<NotificationPreferenceResponse> {
    return this.notificationsService.updatePreferences(userId, dto);
  }
}