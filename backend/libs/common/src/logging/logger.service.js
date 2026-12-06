var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Injectable } from '@nestjs/common';
let StructuredLoggerService = class StructuredLoggerService {
    context;
    constructor(context) {
        this.context = context ?? 'App';
    }
    formatLog(level, message, optionalParams) {
        const logEntry = {
            level,
            message,
            context: this.context,
            timestamp: new Date().toISOString(),
        };
        if (optionalParams && optionalParams.length > 0) {
            const last = optionalParams[optionalParams.length - 1];
            if (last && typeof last === 'object' && !Array.isArray(last)) {
                logEntry.context = { ...logEntry.context, ...last };
            }
            else {
                logEntry.data = optionalParams;
            }
        }
        return JSON.stringify(logEntry);
    }
    log(message, ...optionalParams) {
        console.log(this.formatLog('log', message, optionalParams));
    }
    error(message, trace, ...optionalParams) {
        console.error(this.formatLog('error', message, [...optionalParams, { trace }]));
    }
    warn(message, ...optionalParams) {
        console.warn(this.formatLog('warn', message, optionalParams));
    }
    debug(message, ...optionalParams) {
        console.debug(this.formatLog('debug', message, optionalParams));
    }
    verbose(message, ...optionalParams) {
        console.debug(this.formatLog('verbose', message, optionalParams));
    }
};
StructuredLoggerService = __decorate([
    Injectable()
], StructuredLoggerService);
export { StructuredLoggerService };
//# sourceMappingURL=logger.service.js.map