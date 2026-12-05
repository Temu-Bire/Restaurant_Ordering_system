import { Module, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RabbitMqPublisher } from '@app/messaging/rabbitmq-publisher.js';
import { RabbitMqConsumer } from '@app/messaging/rabbitmq-consumer.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { OutboxModule } from '../outbox/outbox.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [OutboxModule, PrismaModule],
  providers: [
    RabbitMqPublisher,
    RabbitMqConsumer,
    TransactionalOutbox,
  ],
  exports: [
    RabbitMqPublisher,
    RabbitMqConsumer,
    TransactionalOutbox,
  ],
})
export class MessagingModule implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MessagingModule.name);

  constructor(
    private readonly publisher: RabbitMqPublisher,
    private readonly consumer: RabbitMqConsumer,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    const exchange = this.config.get<string>('rabbitmq.exchange') ?? 'catalog.events';
    try {
      await this.publisher.onModuleInit();
      await this.consumer.onModuleInit();
      this.logger.log(`Catalog messaging connected to exchange: ${exchange}`);
    } catch (err) {
      this.logger.error(`Failed to initialize messaging: ${err.message}`);
    }
  }

  async onModuleDestroy() {
    try {
      await this.publisher.onModuleDestroy();
      await this.consumer.onModuleDestroy();
    } catch (err) {
      this.logger.error(`Error closing messaging connections: ${err.message}`);
    }
  }
}