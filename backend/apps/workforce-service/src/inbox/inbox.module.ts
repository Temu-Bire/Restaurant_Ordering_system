import { Module, Global } from '@nestjs/common';
import { WorkforceInboxStorage } from './inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { INBOX_STORAGE } from '@app/messaging/inbox-storage.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    WorkforceInboxStorage,
    { provide: INBOX_STORAGE, useExisting: WorkforceInboxStorage },
  ],
  exports: [WorkforceInboxStorage, INBOX_STORAGE],
})
export class InboxModule {}