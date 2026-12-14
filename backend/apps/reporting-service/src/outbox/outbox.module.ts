import { Module, Global } from '@nestjs/common';
import { ReportingOutboxStorage } from './outbox-storage.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { OUTBOX_STORAGE } from '@app/messaging/outbox-storage.js';
import { TRANSACTION_CLIENT } from '@app/messaging/rabbitmq-consumer.js';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    ReportingOutboxStorage,
    { provide: OUTBOX_STORAGE, useExisting: ReportingOutboxStorage },
    { provide: TRANSACTION_CLIENT, useExisting: PrismaService },
    TransactionalOutbox,
  ],
  exports: [ReportingOutboxStorage, OUTBOX_STORAGE, TRANSACTION_CLIENT, TransactionalOutbox],
})
export class OutboxModule {}
