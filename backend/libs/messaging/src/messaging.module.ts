import { DynamicModule, Module } from '@nestjs/common';
import { MessagingService } from './messaging.service.js';
import { RabbitMqPublisher } from './rabbitmq-publisher.js';
import { RabbitMqConsumer } from './rabbitmq-consumer.js';
import { OutboxProcessor } from './outbox-processor.js';
import { OUTBOX_EXCHANGE, DEFAULT_ORDER_EVENTS_EXCHANGE } from './exchanges.js';

/**
 * Shared messaging module.
 *
 * `MessagingModule.forRoot(exchange)` wires the publisher, consumer and the
 * outbox dispatcher for one service. The exchange argument is the topic
 * exchange this service publishes its own outbox events to.
 *
 * The service must provide its own OUTBOX_STORAGE / INBOX_STORAGE bindings
 * (see each service's OutboxModule/InboxModule); those token bindings are
 * resolved from the global Nest container.
 */
@Module({})
export class MessagingModule {
  static forRoot(exchange?: string): DynamicModule {
    return {
      module: MessagingModule,
      global: true,
      providers: [
        MessagingService,
        RabbitMqPublisher,
        RabbitMqConsumer,
        OutboxProcessor,
        {
          provide: OUTBOX_EXCHANGE,
          useValue: exchange ?? process.env.OUTBOX_EXCHANGE ?? DEFAULT_ORDER_EVENTS_EXCHANGE,
        },
      ],
      exports: [
        MessagingService,
        RabbitMqPublisher,
        RabbitMqConsumer,
        OutboxProcessor,
        OUTBOX_EXCHANGE,
      ],
    };
  }
}
