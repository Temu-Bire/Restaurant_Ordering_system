import { Injectable, Logger } from '@nestjs/common';

/**
 * Common Service - shared utility service.
 * Provides common helper methods used across services.
 */
@Injectable()
export class CommonService {
  private readonly logger = new Logger(CommonService.name);

  generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
  }

  logInfo(message: string, context?: string): void {
    this.logger.log(message, context);
  }
}
