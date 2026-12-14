import { Module, Global } from '@nestjs/common';
import { CatalogOutboxStorage } from './outbox-storage.js';
import { CatalogInboxStorage } from '../inbox/inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { OUTBOX_STORAGE } from '@app/messaging/outbox-storage.js';
import { INBOX_STORAGE } from '@app/messaging/inbox-storage.js';
import { TRANSACTION_CLIENT } from '@app/messaging/rabbitmq-consumer.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    CatalogOutboxStorage,
    CatalogInboxStorage,
    { provide: OUTBOX_STORAGE, useExisting: CatalogOutboxStorage },
    { provide: INBOX_STORAGE, useExisting: CatalogInboxStorage },
    { provide: TRANSACTION_CLIENT, useExisting: PrismaService },
    TransactionalOutbox,
  ],
  exports: [
    CatalogOutboxStorage,
    CatalogInboxStorage,
    OUTBOX_STORAGE,
    INBOX_STORAGE,
    TRANSACTION_CLIENT,
    TransactionalOutbox,
  ],
})
export class OutboxModule {}