import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';

@Injectable()
export class MenuCacheService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MenuCacheService.name);
  private client: any = null;
  private ready = false;

  constructor(@Optional() private readonly redisUrl?: string) {}

  async onModuleInit() {
    const url = this.redisUrl ?? process.env.REDIS_URL;
    if (!url) {
      this.logger.log('REDIS_URL not set; menu cache disabled (pass-through)');
      return;
    }
    try {
      const redis: any = await import('redis');
      this.client = redis.createClient({ url });
      this.client.on('error', (err: Error) => {
        this.logger.warn(`Redis cache error: ${err.message}`);
        this.ready = false;
      });
      await this.client.connect();
      this.ready = true;
      this.logger.log('Redis menu cache connected');
    } catch (err: any) {
      this.logger.warn(`Redis cache unavailable, continuing without cache: ${err.message}`);
      this.client = null;
      this.ready = false;
    }
  }

  async onModuleDestroy() {
    try {
      if (this.client) await this.client.quit();
    } catch {
      // ignore shutdown errors
    }
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.ready || !this.client) return null;
    try {
      const raw = await this.client.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    if (!this.ready || !this.client) return;
    try {
      await this.client.set(key, JSON.stringify(value), { EX: ttlSeconds });
    } catch {
      // cache failures must never break the request path
    }
  }

  async invalidatePattern(pattern: string): Promise<void> {
    if (!this.ready || !this.client) return;
    try {
      const keys: string[] = [];
      if (typeof this.client.scanIterator === 'function') {
        for await (const key of this.client.scanIterator({ MATCH: pattern, COUNT: 100 })) {
          keys.push(key);
        }
      } else if (typeof this.client.keys === 'function') {
        keys.push(...(await this.client.keys(pattern)));
      }
      if (keys.length > 0) await this.client.del(keys);
    } catch {
      // cache failures must never break the request path
    }
  }
}
