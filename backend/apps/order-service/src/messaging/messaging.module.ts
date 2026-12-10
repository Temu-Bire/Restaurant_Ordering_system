import { Module, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RabbitMqPublisher } from '@app/messaging/rabbitmq-publisher.js';
import { RabbitMqConsumer } from '@app/messaging/rabbitmq-consumer.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { MessagingService } from '@app/messaging/messaging.service.js';
import { OutboxProcessor } from './outbox-processor.js';
import { OutboxModule } from '../outbox/outbox.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [OutboxModule, PrismaModule],
  providers: [
    OutboxProcessor,
    RabbitMqPublisher,
    RabbitMqConsumer,
    TransactionalOutbox,
    MessagingService,
    { provide: String, useValue: 'order.events' },
  ],
  exports: [
    OutboxProcessor,
    RabbitMqPublisher,
    RabbitMqConsumer,
    TransactionalOutbox,
    MessagingService,
  ],
})
export class MessagingModule implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MessagingModule.name);

  constructor(
    private readonly publisher: RabbitMqPublisher,
    private readonly consumer: RabbitMqConsumer,
    private readonly outboxProcessor: OutboxProcessor,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    const exchange = this.config.get<string>('rabbitmq.exchange') ?? 'order.events';
    try {
      await this.publisher.onModuleInit();
      await this.consumer.onModuleInit();
      this.outboxProcessor.start();
      this.logger.log(`Order messaging connected to exchange: ${exchange}`);
    } catch (err: any) {
      // RabbitMQ may be unavailable in local/dev environments. Consumers and
      // the outbox publisher will retry on reconnect; events are persisted in
      // the outbox table in the meantime.
      this.logger.error(`Failed to initialize messaging: ${err.message}`);
    }
  }

  async onModuleDestroy() {
    try {
      await this.publisher.onModuleDestroy();
      await this.consumer.onModuleDestroy();
    } catch (err: any) {
      this.logger.error(`Error closing messaging connections: ${err.message}`);
    }
  }
}
