export declare const REQUIRED_ENV_VARS: readonly ["DATABASE_URL", "JWT_SECRET", "PORT", "NODE_ENV"];
export declare class ConfigValidationService {
    private readonly logger;
    validate(requiredVars?: readonly string[]): void;
    validateDatabaseUrl(): void;
    validateJwtSecret(): void;
}
