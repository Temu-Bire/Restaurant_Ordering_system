import { Module, Global } from '@nestjs/common';
import { OrderInboxStorage } from './inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { INBOX_STORAGE } from '@app/messaging/inbox-storage.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    OrderInboxStorage,
    { provide: INBOX_STORAGE, useExisting: OrderInboxStorage },
  ],
  exports: [OrderInboxStorage, INBOX_STORAGE],
})
export class InboxModule {}