import { Module } from '@nestjs/common';
import { ReportingServiceController } from './reporting-service.controller.js';
import { ReportingServiceService } from './reporting-service.service.js';
import { ReportsModule } from './reports/reports.module.js';

@Module({
  imports: [ReportsModule],
  controllers: [ReportingServiceController],
  providers: [ReportingServiceService],
})
export class ReportingServiceModule {}
