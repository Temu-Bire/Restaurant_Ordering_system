import { Module } from '@nestjs/common';
import { EngagementOutboxStorage } from './outbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { OUTBOX_STORAGE } from '@app/messaging/outbox-storage.js';

@Module({
  imports: [PrismaModule],
  providers: [
    EngagementOutboxStorage,
    { provide: OUTBOX_STORAGE, useExisting: EngagementOutboxStorage },
    TransactionalOutbox,
  ],
  exports: [EngagementOutboxStorage, OUTBOX_STORAGE, TransactionalOutbox],
})
export class OutboxModule {}