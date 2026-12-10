import { Module, Global } from '@nestjs/common';
import { KitchenInboxStorage } from './inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { INBOX_STORAGE } from '@app/messaging/inbox-storage.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    KitchenInboxStorage,
    { provide: INBOX_STORAGE, useExisting: KitchenInboxStorage },
  ],
  exports: [KitchenInboxStorage, INBOX_STORAGE],
})
export class InboxModule {}