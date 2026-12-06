import { Injectable, LoggerService as NestLoggerService, LogLevel } from '@nestjs/common';

/**
 * Structured Logging Service.
 * Outputs JSON logs with correlation IDs and consistent fields.
 * Compatible with most log aggregation systems.
 */
@Injectable()
export class StructuredLoggerService implements NestLoggerService {
  private readonly context: string;

  constructor(context?: string) {
    this.context = context ?? 'App';
  }

  private formatLog(
    level: LogLevel,
    message: string,
    optionalParams?: any[],
  ): string {
    const logEntry: Record<string, any> = {
      level,
      message,
      context: this.context,
      timestamp: new Date().toISOString(),
    };

    if (optionalParams && optionalParams.length > 0) {
      const last = optionalParams[optionalParams.length - 1];
      if (last && typeof last === 'object' && !Array.isArray(last)) {
        logEntry.context = { ...logEntry.context, ...last };
      } else {
        logEntry.data = optionalParams;
      }
    }

    return JSON.stringify(logEntry);
  }

  log(message: string, ...optionalParams: any[]): void {
    console.log(this.formatLog('log', message, optionalParams));
  }

  error(message: string, trace?: string, ...optionalParams: any[]): void {
    console.error(
      this.formatLog('error', message, [...optionalParams, { trace }]),
    );
  }

  warn(message: string, ...optionalParams: any[]): void {
    console.warn(this.formatLog('warn', message, optionalParams));
  }

  debug(message: string, ...optionalParams: any[]): void {
    console.debug(this.formatLog('debug', message, optionalParams));
  }

  verbose(message: string, ...optionalParams: any[]): void {
    console.debug(this.formatLog('verbose', message, optionalParams));
  }
}