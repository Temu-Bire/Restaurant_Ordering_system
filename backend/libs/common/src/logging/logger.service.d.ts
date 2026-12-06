import { LoggerService as NestLoggerService } from '@nestjs/common';
export declare class StructuredLoggerService implements NestLoggerService {
    private readonly context;
    constructor(context?: string);
    private formatLog;
    log(message: string, ...optionalParams: any[]): void;
    error(message: string, trace?: string, ...optionalParams: any[]): void;
    warn(message: string, ...optionalParams: any[]): void;
    debug(message: string, ...optionalParams: any[]): void;
    verbose(message: string, ...optionalParams: any[]): void;
}
