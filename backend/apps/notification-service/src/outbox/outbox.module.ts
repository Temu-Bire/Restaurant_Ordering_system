import { Module } from '@nestjs/common';
import { NotificationOutboxStorage } from './outbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';

@Module({
  imports: [PrismaModule],
  providers: [NotificationOutboxStorage, TransactionalOutbox],
  exports: [NotificationOutboxStorage, TransactionalOutbox],
})
export class OutboxModule {}