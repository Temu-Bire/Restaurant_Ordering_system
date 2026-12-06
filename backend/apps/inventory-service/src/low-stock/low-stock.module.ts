import { Module } from '@nestjs/common';
import { LowStockService } from './low-stock.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { OutboxModule } from '../outbox/outbox.module.js';

@Module({
  imports: [PrismaModule, OutboxModule],
  providers: [LowStockService],
  exports: [LowStockService],
})
export class LowStockModule {}
﻿
