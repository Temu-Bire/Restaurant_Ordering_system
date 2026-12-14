import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { CommonModule } from '@app/common/common.module.js';
import { NotificationGateway } from './notification.gateway.js';

@Module({
  imports: [CommonModule, JwtModule],
  providers: [NotificationGateway],
  exports: [NotificationGateway],
})
export class GatewayModule {}
