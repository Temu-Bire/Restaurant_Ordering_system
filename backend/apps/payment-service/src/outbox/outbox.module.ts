import { Module } from '@nestjs/common';
import { PaymentOutboxStorage } from './outbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { OUTBOX_STORAGE } from '@app/messaging/outbox-storage.js';

@Module({
  imports: [PrismaModule],
  providers: [
    PaymentOutboxStorage,
    { provide: OUTBOX_STORAGE, useExisting: PaymentOutboxStorage },
  ],
  exports: [PaymentOutboxStorage, OUTBOX_STORAGE],
})
export class OutboxModule {}