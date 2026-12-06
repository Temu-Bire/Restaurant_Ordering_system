import { Module } from '@nestjs/common';
import { WorkforceOutboxStorage } from './outbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';

@Module({
  imports: [PrismaModule],
  providers: [WorkforceOutboxStorage, TransactionalOutbox],
  exports: [WorkforceOutboxStorage, TransactionalOutbox],
})
export class OutboxModule {}