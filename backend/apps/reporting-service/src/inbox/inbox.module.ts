import { Module, Global } from '@nestjs/common';
import { ReportingInboxStorage } from './inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { INBOX_STORAGE } from '@app/messaging/inbox-storage.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    ReportingInboxStorage,
    { provide: INBOX_STORAGE, useExisting: ReportingInboxStorage },
  ],
  exports: [ReportingInboxStorage, INBOX_STORAGE],
})
export class InboxModule {}