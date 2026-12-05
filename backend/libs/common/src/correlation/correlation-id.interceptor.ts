import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
  createParamDecorator,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { GqlExecutionContext } from '@nestjs/graphql';
import { Request } from 'express';

/**
 * Correlation ID Interceptor.
 * Extracts or generates a correlation ID for each request and adds it to
 * response headers for distributed tracing.
 */
@Injectable()
export class CorrelationIdInterceptor implements NestInterceptor {
  private readonly logger = new Logger(CorrelationIdInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const ctx = GqlExecutionContext.create(context);
    const req = ctx.getContext().req as Request;

    const correlationId =
      req.headers['x-correlation-id'] ??
      req.headers['x-request-id'] ??
      this.generateId();

    // Attach to request for use downstream
    (req as any).correlationId = correlationId;

    const start = Date.now();
    return next.handle().pipe(
      tap(() => {
        const duration = Date.now() - start;
        this.logger.debug(
          `Request ${req.method} ${req.url} completed in ${duration}ms`,
          { correlationId },
        );
      }),
    );
  }

  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
  }
}

/**
 * Decorator to inject the correlation ID from the request.
 * Usage: @CorrelationId() correlationId: string
 */
export const CorrelationId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const gqlCtx = GqlExecutionContext.create(ctx);
    const req = gqlCtx.getContext().req;
    return req['correlationId'];
  },
);

