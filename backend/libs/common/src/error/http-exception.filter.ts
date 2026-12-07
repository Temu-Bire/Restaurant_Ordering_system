import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ExceptionFilter, ArgumentsHost, ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import type { Request } from 'express';

/**
 * Global Error Filter.
 * Catches all exceptions and returns a consistent error response format.
 * Includes correlation ID for tracing.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const gqlContext = GqlExecutionContext.create(host as unknown as ExecutionContext);
    const req = gqlContext.getContext().req as Request;
    const correlationId = (req as any).correlationId ?? 'unknown';

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const message =
      exception instanceof HttpException
        ? exception.getResponse()
        : 'Internal server error';

    this.logger.error(
      `Exception: ${status} - ${JSON.stringify(message)}`,
      exception instanceof Error ? exception.stack : undefined,
      { correlationId, path: req.url, method: req.method },
    );

    const response = {
      statusCode: status,
      timestamp: new Date().toISOString(),
      correlationId,
      message:
        typeof message === 'string'
          ? message
          : (message as any).message ?? 'Unknown error',
    };

    if (gqlContext.getContext().res) {
      gqlContext.getContext().res.status(status).json(response);
    } else {
      // GraphQL context
      throw exception;
    }
  }
}