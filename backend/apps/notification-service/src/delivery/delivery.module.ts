import { Module } from '@nestjs/common';
import { LogOnlyEmailAdapter } from './log-only-email.adapter.js';
import { LogOnlySmsAdapter } from './log-only-sms.adapter.js';

@Module({
  providers: [
    LogOnlyEmailAdapter,
    LogOnlySmsAdapter,
    {
      provide: 'EMAIL_ADAPTER',
      useExisting: LogOnlyEmailAdapter,
    },
    {
      provide: 'SMS_ADAPTER',
      useExisting: LogOnlySmsAdapter,
    },
  ],
  exports: ['EMAIL_ADAPTER', 'SMS_ADAPTER', LogOnlyEmailAdapter, LogOnlySmsAdapter],
})
export class DeliveryModule {}