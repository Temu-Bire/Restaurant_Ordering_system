import { Module } from '@nestjs/common';
import { MessagingService } from './messaging.service.js';
import { RabbitMqPublisher } from './rabbitmq-publisher.js';
import { RabbitMqConsumer } from './rabbitmq-consumer.js';
import { TransactionalOutbox } from './transactional-outbox.js';

@Module({
  providers: [MessagingService, RabbitMqPublisher, RabbitMqConsumer, TransactionalOutbox],
  exports: [MessagingService, RabbitMqPublisher, RabbitMqConsumer, TransactionalOutbox],
})
export class MessagingModule {}
