import { SetMetadata } from '@nestjs/common';

/**
 * Decorator to mark a route as public (no authentication required).
 * Re-exported from roles.decorator.ts to avoid duplicate exports.
 */
export { Public } from './roles.decorator.js';