import { Module } from '@nestjs/common';
import { PaymentOutboxStorage } from './outbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  providers: [PaymentOutboxStorage],
  exports: [PaymentOutboxStorage],
})
export class OutboxModule {}