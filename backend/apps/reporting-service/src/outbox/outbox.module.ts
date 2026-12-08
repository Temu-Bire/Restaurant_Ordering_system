import { Module } from '@nestjs/common';
import { ReportingOutboxStorage } from './outbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { OUTBOX_STORAGE } from '@app/messaging/outbox-storage.js';

@Module({
  imports: [PrismaModule],
  providers: [
    ReportingOutboxStorage,
    { provide: OUTBOX_STORAGE, useExisting: ReportingOutboxStorage },
    TransactionalOutbox,
  ],
  exports: [ReportingOutboxStorage, OUTBOX_STORAGE, TransactionalOutbox],
})
export class OutboxModule {}