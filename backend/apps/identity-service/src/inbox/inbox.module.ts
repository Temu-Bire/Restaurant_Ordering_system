import { Module, Global } from '@nestjs.common';
import { IdentityInboxStorage } from './inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { INBOX_STORAGE } from '@app/messaging/inbox-storage.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    IdentityInboxStorage,
    { provide: INBOX_STORAGE, useExisting: IdentityInboxStorage },
  ],
  exports: [IdentityInboxStorage, INBOX_STORAGE],
})
export class InboxModule {}