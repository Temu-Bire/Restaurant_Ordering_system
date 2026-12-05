import { Module, Global } from '@nestjs/common';
import { IdentityOutboxStorage } from './outbox-storage.js';
import { IdentityInboxStorage } from '../inbox/inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    IdentityOutboxStorage,
    IdentityInboxStorage,
    TransactionalOutbox,
  ],
  exports: [
    IdentityOutboxStorage,
    IdentityInboxStorage,
    TransactionalOutbox,
  ],
})
export class OutboxModule {}