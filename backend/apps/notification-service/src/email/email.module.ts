import { Module } from '@nestjs/common';
import { IdentityClient } from '../clients/identity.client.js';
import { EmailService } from './email.service.js';

@Module({
  providers: [IdentityClient, EmailService],
  exports: [IdentityClient, EmailService],
})
export class EmailModule {}
