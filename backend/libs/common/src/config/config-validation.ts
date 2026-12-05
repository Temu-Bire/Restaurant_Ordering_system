import { Injectable, Logger } from '@nestjs/common';

/**
 * Required environment variables per service.
 * Each service can extend this list with its own required variables.
 */
export const REQUIRED_ENV_VARS = [
  'DATABASE_URL',
  'JWT_SECRET',
  'PORT',
  'NODE_ENV',
] as const;

/**
 * Configuration Validation Service.
 * Validates that all required environment variables are present
 * and throws a clear error if any are missing.
 */
@Injectable()
export class ConfigValidationService {
  private readonly logger = new Logger(ConfigValidationService.name);

  validate(requiredVars: string[] = REQUIRED_ENV_VARS as string[]): void {
    const missing: string[] = [];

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

  validateDatabaseUrl(): void {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error('DATABASE_URL is required');
    }
    // Basic format check
    if (!url.startsWith('postgresql://') && !url.startsWith('postgres://')) {
      throw new Error('DATABASE_URL must be a PostgreSQL connection string');
    }
  }

  validateJwtSecret(): void {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET is required');
    }
    if (secret.length < 32) {
      this.logger.warn(
        'JWT_SECRET is shorter than 32 characters; consider using a stronger secret',
      );
    }
  }
}