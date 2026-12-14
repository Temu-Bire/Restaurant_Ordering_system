import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { MessagingService } from './messaging.service.js';
import { OUTBOX_EXCHANGE } from './exchanges.js';

/**
 * Shared transactional-outbox dispatcher.
 *
 * Every service that owns an Outbox table runs this worker. It periodically
 * reads unprocessed rows from that service's outbox and publishes them to the
 * shared domain exchange. The publisher marks a row processed only after the
 * broker confirms the publish, so a crash cannot silently lose an event.
 */
@Injectable()
export class OutboxProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxProcessor.name);
  private intervalRef?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly messaging: MessagingService,
    @Inject(OUTBOX_EXCHANGE) private readonly exchange: string,
  ) {}

  start(): void {
    if (this.intervalRef) return;
    if (process.env.MESSAGING_DISABLED === 'true') {
      this.logger.warn('Outbox processor disabled by MESSAGING_DISABLED');
      return;
    }

    // Sweep immediately so events saved just before startup are delivered
    // without waiting for the first interval.
    void this.sweep();

    this.intervalRef = setInterval(() => {
      void this.sweep();
    }, Number(process.env.OUTBOX_SWEEP_MS ?? 5_000));

    this.logger.log(`Outbox processor started (exchange: ${this.exchange})`);
  }

  private async sweep(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.messaging.publishPendingOutbox(this.exchange);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Outbox publish sweep failed: ${message}`);
    } finally {
      this.running = false;
    }
  }

  async onModuleInit(): Promise<void> {
    this.start();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.intervalRef) {
      clearInterval(this.intervalRef);
      this.intervalRef = undefined;
    }
  }
}
