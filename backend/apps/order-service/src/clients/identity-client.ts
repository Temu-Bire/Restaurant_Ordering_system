import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Lightweight HTTP client to the identity service.
 * Used only for immediate, per-request lookups (e.g. validating that a
 * delivery address exists and belongs to the placing customer).
 * Order service never stores a live link to the identity database.
 */
interface Address {
  id: string;
  userId: string;
  label: string;
  recipientName: string;
  phone: string;
  city: string;
  area: string;
  street: string;
  landmark?: string | null;
  building?: string | null;
  apartment?: string | null;
  latitude: number;
  longitude: number;
  isDefault: boolean;
}

@Injectable()
export class IdentityClient implements OnModuleInit {
  private readonly logger = new Logger(IdentityClient.name);
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(private readonly config: ConfigService) {
    this.baseUrl = this.config.get<string>('identity.url') ?? 'http://localhost:3001';
    this.timeoutMs = this.config.get<number>('identity.timeoutMs') ?? 2000;
  }

  async onModuleInit() {
    this.logger.log(
      `Identity client initialized (baseUrl: ${this.baseUrl}, timeout: ${this.timeoutMs}ms)`,
    );
  }

  private async fetchJson<T>(path: string, authorization?: string): Promise<T | null> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (authorization) headers.Authorization = authorization;
      const res = await fetch(`${this.baseUrl}${path}`, {
        signal: controller.signal,
        headers,
      });
      if (!res.ok) {
        return null;
      }
      return (await res.json()) as T;
    } catch (err: any) {
      this.logger.debug(`Identity ${path} unavailable: ${err.message}`);
      return null;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async getAddress(addressId: string, customerId: string, authorization?: string): Promise<Address | null> {
    const address = await this.fetchJson<Address>(`/addresses/${addressId}`, authorization);
    if (!address) {
      return null;
    }
    if (address.userId !== customerId) {
      this.logger.warn(
        `Address ${addressId} does not belong to customer ${customerId}`,
      );
      return null;
    }
    return address;
  }
}
