import { Injectable, Logger } from '@nestjs/common';

export interface IdentityContact {
  id: string;
  email: string;
  fullName: string;
  globalRole: string;
}

/**
 * Reads a user's contact details from Identity over HTTP. Notification Service
 * never owns user data, so the email address is fetched on demand using the
 * shared internal token.
 */
@Injectable()
export class IdentityClient {
  private readonly logger = new Logger(IdentityClient.name);
  private readonly cache = new Map<string, { contact: IdentityContact | null; expiresAt: number }>();

  async getContact(userId: string): Promise<IdentityContact | null> {
    const cached = this.cache.get(userId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.contact;
    }

    const base = (process.env.IDENTITY_SERVICE_URL ?? 'http://localhost:3011').replace(/\/+$/, '');
    try {
      const response = await fetch(
        `${base}/api/internal/users/${encodeURIComponent(userId)}/contact`,
        {
          headers: {
            'x-internal-token': process.env.INTERNAL_API_TOKEN ?? '',
          },
        },
      );

      if (!response.ok) {
        this.logger.warn(
          `Identity contact lookup failed for ${userId}: ${response.status}`,
        );
        return null;
      }

      const contact = (await response.json()) as IdentityContact;
      this.cache.set(userId, { contact, expiresAt: Date.now() + 60_000 });
      return contact;
    } catch (err: unknown) {
      this.logger.warn(
        `Identity contact lookup error for ${userId}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return null;
    }
  }
}
