import { Module } from '@nestjs/common';
import { PaymentInboxStorage } from './inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  providers: [PaymentInboxStorage],
  exports: [PaymentInboxStorage],
})
export class InboxModule {}