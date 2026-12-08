import { Module } from '@nestjs/common';
import { NotificationOutboxStorage } from './outbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { OUTBOX_STORAGE } from '@app/messaging/outbox-storage.js';

@Module({
  imports: [PrismaModule],
  providers: [
    NotificationOutboxStorage,
    { provide: OUTBOX_STORAGE, useExisting: NotificationOutboxStorage },
    TransactionalOutbox,
  ],
  exports: [NotificationOutboxStorage, OUTBOX_STORAGE, TransactionalOutbox],
})
export class OutboxModule {}