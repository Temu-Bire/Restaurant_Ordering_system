import { Module } from '@nestjs/common';
import { WorkforceEventConsumer } from './workforce-event.consumer.js';
import { EmployeesModule } from '../employees/employees.module.js';
import { ShiftsModule } from '../shifts/shifts.module.js';
import { AttendanceModule } from '../attendance/attendance.module.js';
import { MessagingModule } from '@app/messaging/messaging.module.js';
import { OutboxModule } from '../outbox/outbox.module.js';

@Module({
  imports: [EmployeesModule, ShiftsModule, AttendanceModule, MessagingModule, OutboxModule],
  providers: [WorkforceEventConsumer],
})
export class EventsModule {}