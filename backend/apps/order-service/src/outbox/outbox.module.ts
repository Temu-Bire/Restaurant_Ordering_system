import { Module, Global } from '@nestjs/common';
import { OrderOutboxStorage } from './outbox-storage.js';
import { OrderInboxStorage } from '../inbox/inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { OUTBOX_STORAGE } from '@app/messaging/outbox-storage.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    OrderOutboxStorage,
    OrderInboxStorage,
    { provide: OUTBOX_STORAGE, useExisting: OrderOutboxStorage },
    TransactionalOutbox,
  ],
  exports: [
    OrderOutboxStorage,
    OrderInboxStorage,
    OUTBOX_STORAGE,
    TransactionalOutbox,
  ],
})
export class OutboxModule {}
