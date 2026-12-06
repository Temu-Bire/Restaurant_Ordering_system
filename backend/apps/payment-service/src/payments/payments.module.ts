import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { OutboxModule } from '../outbox/outbox.module.js';
import { InboxModule } from '../inbox/inbox.module.js';
import { ReceiptService } from '../services/receipt.service.js';
import { ChapaGateway } from '../gateways/chapa.gateway.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { MessagingModule } from '@app/messaging/messaging.module.js';

@Module({
  imports: [PrismaModule, OutboxModule, InboxModule, MessagingModule],
  controllers: [PaymentsController],
  providers: [
    PaymentsService,
    ReceiptService,
    ChapaGateway,
    TransactionalOutbox,
  ],
  exports: [PaymentsService],
})
export class PaymentsModule {}