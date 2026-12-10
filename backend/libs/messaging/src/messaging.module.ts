import { Module } from '@nestjs/common';
import { MessagingService } from './messaging.service.js';
import { RabbitMqPublisher } from './rabbitmq-publisher.js';
import { RabbitMqConsumer } from './rabbitmq-consumer.js';

@Module({
  providers: [MessagingService, RabbitMqPublisher, RabbitMqConsumer],
  exports: [MessagingService, RabbitMqPublisher, RabbitMqConsumer],
})
export class MessagingModule {}
