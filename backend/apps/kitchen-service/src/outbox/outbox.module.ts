import { Module } from '@nestjs/common';
import { KitchenOutboxStorage } from './outbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { OUTBOX_STORAGE } from '@app/messaging/outbox-storage.js';

@Module({
  imports: [PrismaModule],
  providers: [
    KitchenOutboxStorage,
    { provide: OUTBOX_STORAGE, useExisting: KitchenOutboxStorage },
    TransactionalOutbox,
  ],
  exports: [KitchenOutboxStorage, OUTBOX_STORAGE, TransactionalOutbox],
})
export class OutboxModule {}