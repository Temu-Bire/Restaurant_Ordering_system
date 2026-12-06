import { Module } from '@nestjs/common';
import { KitchenInboxStorage } from './inbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  providers: [KitchenInboxStorage],
  exports: [KitchenInboxStorage],
})
export class InboxModule {}