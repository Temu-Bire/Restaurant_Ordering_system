import { Module, Global } from '@nestjs/common';
import { EngagementInboxStorage } from './inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { INBOX_STORAGE } from '@app/messaging/inbox-storage.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    EngagementInboxStorage,
    { provide: INBOX_STORAGE, useExisting: EngagementInboxStorage },
  ],
  exports: [EngagementInboxStorage, INBOX_STORAGE],
})
export class InboxModule {}