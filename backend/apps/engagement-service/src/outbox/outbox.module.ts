import { Module } from '@nestjs/common';
import { EngagementOutboxStorage } from './outbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';

@Module({
  imports: [PrismaModule],
  providers: [EngagementOutboxStorage, TransactionalOutbox],
  exports: [EngagementOutboxStorage, TransactionalOutbox],
})
export class OutboxModule {}