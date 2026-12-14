import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { MessagingService } from '@app/messaging/messaging.service.js';
import { OUTBOX_EXCHANGE } from '@app/messaging/exchanges.js';

/**
 * Outbox Processor.
 * Periodically dispatches pending transactional-outbox entries to RabbitMQ so
 * that events are published reliably even if the initial commit succeeded but
 * the publisher was temporarily unavailable.
 */
@Injectable()
export class OutboxProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxProcessor.name);
  private intervalRef?: NodeJS.Timeout;

  constructor(
    private readonly messaging: MessagingService,
    @Inject(OUTBOX_EXCHANGE) private readonly exchange: string,
  ) {}

  start() {
    if (this.intervalRef) return;
    this.intervalRef = setInterval(() => {
      void this.messaging
        .publishPendingOutbox(this.exchange)
        .catch((err) => this.logger.warn(`Outbox publish sweep failed: ${err.message}`));
    }, 5_000);
    this.logger.log(`Outbox processor started (exchange: ${this.exchange}, 5s sweep)`);
  }

  async onModuleInit() {
    this.start();
  }

  async onModuleDestroy() {
    if (this.intervalRef) {
      clearInterval(this.intervalRef);
      this.intervalRef = undefined;
    }
  }
}
