import { Module, Global } from '@nestjs/common';
import { NotificationInboxStorage } from './inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { INBOX_STORAGE } from '@app/messaging/inbox-storage.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    NotificationInboxStorage,
    { provide: INBOX_STORAGE, useExisting: NotificationInboxStorage },
  ],
  exports: [NotificationInboxStorage, INBOX_STORAGE],
})
export class InboxModule {}
