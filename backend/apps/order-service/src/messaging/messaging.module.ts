import { Module, Global } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RabbitMqPublisher } from '@app/messaging/rabbitmq-publisher.js';
import { RabbitMqConsumer } from '@app/messaging/rabbitmq-consumer.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { MessagingService } from '@app/messaging/messaging.service.js';
import { OUTBOX_EXCHANGE } from '@app/messaging/exchanges.js';
import { OutboxProcessor } from './outbox-processor.js';
import { OutboxModule } from '../outbox/outbox.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Global()
@Module({
  imports: [OutboxModule, PrismaModule],
  providers: [
    OutboxProcessor,
    RabbitMqPublisher,
    RabbitMqConsumer,
    TransactionalOutbox,
    MessagingService,
    {
      provide: OUTBOX_EXCHANGE,
      useFactory: (config: ConfigService) =>
        config.get<string>('rabbitmq.exchange') ?? 'order.events',
      inject: [ConfigService],
    },
  ],
  exports: [
    OutboxProcessor,
    RabbitMqPublisher,
    RabbitMqConsumer,
    TransactionalOutbox,
    MessagingService,
  ],
})
export class MessagingModule {}
