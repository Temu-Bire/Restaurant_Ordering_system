import { Module } from '@nestjs/common';
import { NotificationInboxStorage } from './inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  providers: [NotificationInboxStorage],
  exports: [NotificationInboxStorage],
})
export class InboxModule {}