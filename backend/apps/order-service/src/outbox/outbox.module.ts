import { Module, Global } from '@nestjs/common';
import { OrderOutboxStorage } from './outbox-storage.js';
import { OrderInboxStorage } from '../inbox/inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    OrderOutboxStorage,
    OrderInboxStorage,
    TransactionalOutbox,
  ],
  exports: [
    OrderOutboxStorage,
    OrderInboxStorage,
    TransactionalOutbox,
  ],
})
export class OutboxModule {}
