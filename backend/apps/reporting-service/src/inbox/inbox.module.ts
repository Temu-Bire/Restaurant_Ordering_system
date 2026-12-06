import { Module } from '@nestjs/common';
import { ReportingInboxStorage } from './inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  providers: [ReportingInboxStorage],
  exports: [ReportingInboxStorage],
})
export class InboxModule {}