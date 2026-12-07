import { SetMetadata, createParamDecorator } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Role } from '@app/contracts';
import { GqlExecutionContext } from '@nestjs/graphql';

/**
 * Decorator to mark a route as requiring specific roles.
 * Usage: @Roles(Role.CASHIER, Role.BRANCH_MANAGER)
 */
export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);

/**
 * Decorator to mark a route as requiring a specific role at a specific branch.
 * Usage: @BranchRole({ roles: [Role.CASHIER], branchIdParam: 'branchId' })
 */
export const BranchRole = (config: {
  roles: Role[];
  branchIdParam?: string;
}) => SetMetadata('branchRole', config);

/**
 * Decorator to mark a route as public (no authentication required).
 */
export const Public = () => SetMetadata('isPublic', true);

/**
 * Decorator to inject the current authenticated user from the JWT.
 * Usage: @CurrentUser() user: JwtPayload
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const gqlCtx = GqlExecutionContext.create(ctx);
    const req = gqlCtx.getContext().req;
    return req['user'];
  },
);