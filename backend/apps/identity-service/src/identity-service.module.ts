import { Module } from '@nestjs/common';
import { IdentityServiceController } from './identity-service.controller.js';
import { IdentityServiceService } from './identity-service.service.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { AddressesModule } from './addresses/addresses.module.js';

@Module({
  imports: [AuthModule, UsersModule, AddressesModule],
  controllers: [IdentityServiceController],
  providers: [IdentityServiceService],
})
export class IdentityServiceModule {}
