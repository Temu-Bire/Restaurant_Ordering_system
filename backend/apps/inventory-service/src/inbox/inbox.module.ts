import { Module, Global } from '@nestjs/common';
import { InventoryInboxStorage } from './inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { INBOX_STORAGE } from '@app/messaging/inbox-storage.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    InventoryInboxStorage,
    { provide: INBOX_STORAGE, useExisting: InventoryInboxStorage },
  ],
  exports: [InventoryInboxStorage, INBOX_STORAGE],
})
export class InboxModule {}