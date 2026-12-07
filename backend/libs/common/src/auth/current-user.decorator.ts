import { createParamDecorator } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import type { JwtPayload } from '@app/contracts';

/**
 * Decorator to inject the current authenticated user from the JWT.
 * Usage: @CurrentUser() user: JwtPayload
 * Re-exported from roles.decorator.ts to avoid duplicate exports.
 */
export { CurrentUser } from './roles.decorator.js';