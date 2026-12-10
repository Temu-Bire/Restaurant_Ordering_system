import { Module, Global } from '@nestjs/common';
import { PaymentInboxStorage } from './inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { INBOX_STORAGE } from '@app/messaging/inbox-storage.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    PaymentInboxStorage,
    { provide: INBOX_STORAGE, useExisting: PaymentInboxStorage },
  ],
  exports: [PaymentInboxStorage, INBOX_STORAGE],
})
export class InboxModule {}