import { Module, Global } from '@nestjs.common';
import { CatalogInboxStorage } from './inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { INBOX_STORAGE } from '@app/messaging/inbox-storage.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    CatalogInboxStorage,
    { provide: INBOX_STORAGE, useExisting: CatalogInboxStorage },
  ],
  exports: [CatalogInboxStorage, INBOX_STORAGE],
})
export class InboxModule {}