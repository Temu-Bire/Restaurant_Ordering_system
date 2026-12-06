import { Module } from '@nestjs/common';
import { ReportingOutboxStorage } from './outbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';

@Module({
  imports: [PrismaModule],
  providers: [ReportingOutboxStorage, TransactionalOutbox],
  exports: [ReportingOutboxStorage, TransactionalOutbox],
})
export class OutboxModule {}