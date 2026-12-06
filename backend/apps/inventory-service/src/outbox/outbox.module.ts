import { Module, Global } from '@nestjs/common';
import { InventoryOutboxStorage } from './outbox-storage.js';
import { InventoryInboxStorage } from '../inbox/inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    InventoryOutboxStorage,
    InventoryInboxStorage,
    TransactionalOutbox,
  ],
  exports: [
    InventoryOutboxStorage,
    InventoryInboxStorage,
    TransactionalOutbox,
  ],
})
export class OutboxModule {}
﻿
