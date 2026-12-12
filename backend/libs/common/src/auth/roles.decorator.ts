import { SetMetadata, createParamDecorator } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Role } from '@app/contracts';
import { GqlExecutionContext } from '@nestjs/graphql';

export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);

export const Public = () => SetMetadata('isPublic', true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const gqlCtx = GqlExecutionContext.create(ctx);
    const req = gqlCtx.getContext().req;
    return req['user'];
  },
);
