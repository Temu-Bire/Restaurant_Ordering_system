import { Module } from '@nestjs/common';
import { WorkforceInboxStorage } from './inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  providers: [WorkforceInboxStorage],
  exports: [WorkforceInboxStorage],
})
export class InboxModule {}