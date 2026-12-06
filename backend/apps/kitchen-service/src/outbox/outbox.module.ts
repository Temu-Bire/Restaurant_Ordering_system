import { Module } from '@nestjs/common';
import { KitchenOutboxStorage } from './outbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';

@Module({
  imports: [PrismaModule],
  providers: [KitchenOutboxStorage, TransactionalOutbox],
  exports: [KitchenOutboxStorage, TransactionalOutbox],
})
export class OutboxModule {}