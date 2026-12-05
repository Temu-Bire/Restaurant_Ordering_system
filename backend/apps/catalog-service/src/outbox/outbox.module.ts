import { Module, Global } from '@nestjs/common';
import { CatalogOutboxStorage } from './outbox-storage.js';
import { CatalogInboxStorage } from '../inbox/inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    CatalogOutboxStorage,
    CatalogInboxStorage,
    TransactionalOutbox,
  ],
  exports: [
    CatalogOutboxStorage,
    CatalogInboxStorage,
    TransactionalOutbox,
  ],
})
export class OutboxModule {}