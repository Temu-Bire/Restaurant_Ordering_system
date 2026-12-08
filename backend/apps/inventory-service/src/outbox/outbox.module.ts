import { Module, Global } from '@nestjs/common';
import { InventoryOutboxStorage } from './outbox-storage.js';
import { InventoryInboxStorage } from '../inbox/inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { OUTBOX_STORAGE } from '@app/messaging/outbox-storage.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    InventoryOutboxStorage,
    InventoryInboxStorage,
    { provide: OUTBOX_STORAGE, useExisting: InventoryOutboxStorage },
    TransactionalOutbox,
  ],
  exports: [
    InventoryOutboxStorage,
    InventoryInboxStorage,
    OUTBOX_STORAGE,
    TransactionalOutbox,
  ],
})
export class OutboxModule {}
﻿
