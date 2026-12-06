import { SetMetadata, createParamDecorator } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
export const Roles = (...roles) => SetMetadata('roles', roles);
export const BranchRole = (config) => SetMetadata('branchRole', config);
export const Public = () => SetMetadata('isPublic', true);
export const CurrentUser = createParamDecorator((_data, ctx) => {
    const gqlCtx = GqlExecutionContext.create(ctx);
    const req = gqlCtx.getContext().req;
    return req['user'];
});
//# sourceMappingURL=roles.decorator.js.map