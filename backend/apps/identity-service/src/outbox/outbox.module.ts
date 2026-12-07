import { Module, Global } from '@nestjs/common';
import { IdentityOutboxStorage } from './outbox-storage.js';
import { IdentityInboxStorage } from '../inbox/inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { OUTBOX_STORAGE } from '@app/messaging/outbox-storage.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    IdentityOutboxStorage,
    IdentityInboxStorage,
    { provide: OUTBOX_STORAGE, useExisting: IdentityOutboxStorage },
    TransactionalOutbox,
  ],
  exports: [
    IdentityOutboxStorage,
    IdentityInboxStorage,
    OUTBOX_STORAGE,
    TransactionalOutbox,
  ],
})
export class OutboxModule {}