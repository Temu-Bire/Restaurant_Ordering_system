import { Module } from '@nestjs/common';
import { EngagementInboxStorage } from './inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  providers: [EngagementInboxStorage],
  exports: [EngagementInboxStorage],
})
export class InboxModule {}