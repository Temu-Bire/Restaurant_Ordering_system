var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var ConfigValidationService_1;
import { Injectable, Logger } from '@nestjs/common';
export const REQUIRED_ENV_VARS = [
    'DATABASE_URL',
    'JWT_SECRET',
    'PORT',
    'NODE_ENV',
];
let ConfigValidationService = ConfigValidationService_1 = class ConfigValidationService {
    logger = new Logger(ConfigValidationService_1.name);
    validate(requiredVars = REQUIRED_ENV_VARS) {
        const missing = [];
        for (const varName of requiredVars) {
            if (!process.env[varName]) {
                missing.push(varName);
            }
        }
        if (missing.length > 0) {
            const msg = `Missing required environment variables: ${missing.join(', ')}`;
            this.logger.error(msg);
            throw new Error(msg);
        }
        this.logger.log('Configuration validation passed');
    }
    validateDatabaseUrl() {
        const url = process.env.DATABASE_URL;
        if (!url) {
            throw new Error('DATABASE_URL is required');
        }
        if (!url.startsWith('postgresql://') && !url.startsWith('postgres://')) {
            throw new Error('DATABASE_URL must be a PostgreSQL connection string');
        }
    }
    validateJwtSecret() {
        const secret = process.env.JWT_SECRET;
        if (!secret) {
            throw new Error('JWT_SECRET is required');
        }
        if (secret.length < 32) {
            this.logger.warn('JWT_SECRET is shorter than 32 characters; consider using a stronger secret');
        }
    }
};
ConfigValidationService = ConfigValidationService_1 = __decorate([
    Injectable()
], ConfigValidationService);
export { ConfigValidationService };
//# sourceMappingURL=config-validation.js.map