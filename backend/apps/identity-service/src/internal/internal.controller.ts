import {
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Param,
} from '@nestjs/common';
import { UsersService } from '../users/users.service.js';

/**
 * Internal, service-to-service endpoints. Protected by a shared token rather
 * than a user JWT and never exposed through the API gateway.
 */
@Controller('internal')
export class InternalController {
  constructor(private readonly users: UsersService) {}

  @Get('users/:id/contact')
  async contact(
    @Param('id') id: string,
    @Headers('x-internal-token') token?: string,
  ) {
    const expected = process.env.INTERNAL_API_TOKEN;
    if (!expected) {
      throw new ForbiddenException('Internal endpoint is disabled');
    }
    if (token !== expected) {
      throw new ForbiddenException('Invalid internal token');
    }
    return this.users.getContact(id);
  }
}
