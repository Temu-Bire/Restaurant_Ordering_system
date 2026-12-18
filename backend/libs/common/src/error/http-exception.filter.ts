import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';

/**
 * Global HTTP error filter.
 *
 * Returns a consistent JSON error shape for REST responses (this system is
 * HTTP-only — there is no GraphQL endpoint) and includes a correlation ID for
 * tracing. Never leaks stack traces to clients.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();

    const correlationId =
      (req as Request & { correlationId?: string }).correlationId ?? 'unknown';
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    let message: string | string[] = 'Internal server error';
    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const candidate = (body as { message?: unknown }).message;
        if (typeof candidate === 'string' || Array.isArray(candidate)) {
          message = candidate as string | string[];
        } else {
          message = exception.message;
        }
      } else {
        message = exception.message;
      }
    }

    this.logger.error(
      `Exception: ${status} - ${
        typeof message === 'string' ? message : JSON.stringify(message)
      }`,
      exception instanceof Error ? exception.stack : undefined,
      { correlationId, path: req.url, method: req.method },
    );

    if (res.headersSent) return;

    res.status(status).json({
      statusCode: status,
      timestamp: new Date().toISOString(),
      correlationId,
      message,
      path: req.originalUrl ?? req.url,
    });
  }
}
