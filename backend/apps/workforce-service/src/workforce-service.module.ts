import { Module } from '@nestjs/common';
import { WorkforceServiceController } from './workforce-service.controller.js';
import { WorkforceServiceService } from './workforce-service.service.js';
import { EmployeesModule } from './employees/employees.module.js';
import { ShiftsModule } from './shifts/shifts.module.js';
import { AttendanceModule } from './attendance/attendance.module.js';

@Module({
  imports: [EmployeesModule, ShiftsModule, AttendanceModule],
  controllers: [WorkforceServiceController],
  providers: [WorkforceServiceService],
})
export class WorkforceServiceModule {}
