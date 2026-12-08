import { Module } from '@nestjs/common';
import { WorkforceOutboxStorage } from './outbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { OUTBOX_STORAGE } from '@app/messaging/outbox-storage.js';

@Module({
  imports: [PrismaModule],
  providers: [
    WorkforceOutboxStorage,
    { provide: OUTBOX_STORAGE, useExisting: WorkforceOutboxStorage },
    TransactionalOutbox,
  ],
  exports: [WorkforceOutboxStorage, OUTBOX_STORAGE, TransactionalOutbox],
})
export class OutboxModule {}