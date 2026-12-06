import { Module } from '@nestjs/common';
import { ReportingEventConsumer } from './reporting-event.consumer.js';
import { ReportsModule } from '../reports/reports.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { OutboxModule } from '../outbox/outbox.module.js';
import { MessagingModule } from '@app/messaging/messaging.module.js';

@Module({
  imports: [
    ReportsModule,
    PrismaModule,
    OutboxModule,
    MessagingModule,
  ],
  providers: [ReportingEventConsumer],
  exports: [ReportingEventConsumer],
})
export class EventsModule {}