import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { MessagingService } from '@app/messaging/messaging.service.js';

/**
 * Outbox Processor.
 * Periodically dispatches pending transactional-outbox entries to RabbitMQ so
 * that events are published reliably even if the initial commit succeeded but
 * the publisher was temporarily unavailable.
 */
@Injectable()
export class OutboxProcessor implements OnModuleDestroy {
  private readonly logger = new Logger(OutboxProcessor.name);
  private intervalRef?: NodeJS.Timeout;

  constructor(
    private readonly messaging: MessagingService,
    private readonly exchange: string,
  ) {}

  start() {
    this.intervalRef = setInterval(() => {
      void this.messaging
        .publishPendingOutbox(this.exchange)
        .catch((err) => this.logger.warn(`Outbox publish sweep failed: ${err.message}`));
    }, 5_000);
    this.logger.log(`Outbox processor started (exchange: ${this.exchange}, 5s sweep)`);
  }

  async onModuleDestroy() {
    if (this.intervalRef) {
      clearInterval(this.intervalRef);
      this.intervalRef = undefined;
    }
  }
}
