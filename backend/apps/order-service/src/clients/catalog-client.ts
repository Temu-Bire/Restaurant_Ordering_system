import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MenuItemAvailabilityChangedPayload,
  MenuItemCreatedPayload,
  MenuItemDeletedPayload,
  MenuItemUpdatedPayload,
  SettingsChangedPayload,
} from '@app/contracts/events.js';

interface SnapshotFood {
  foodId: string;
  name: string;
  price: string;
  isAvailable: boolean;
  categoryId?: string;
  categoryName?: string;
  /** Fulfillment type snapshot so order items can be routed without re-calling
   *  the catalog (PREPARED = kitchen, READY_TO_SERVE = waiter). */
  fulfillmentType?: string;
}

interface SnapshotSettings {
  taxRate: number;
  currency: string;
  deliveryFee: number;
  dineInEnabled: boolean;
  takeawayEnabled: boolean;
  deliveryEnabled: boolean;
  maxDeliveryDistanceKm: number;
  minDeliveryOrderAmount: number;
  restaurantLat?: number;
  restaurantLng?: number;
}

const DEFAULT_SETTINGS: SnapshotSettings = {
  taxRate: 15,
  currency: 'ETB',
  deliveryFee: 50,
  dineInEnabled: true,
  takeawayEnabled: true,
  deliveryEnabled: true,
  maxDeliveryDistanceKm: 15,
  minDeliveryOrderAmount: 0,
  restaurantLat: 9.005401,
  restaurantLng: 38.763611,
};

@Injectable()
export class CatalogClient implements OnModuleInit {
  private readonly logger = new Logger(CatalogClient.name);
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  private readonly foodCache = new Map<string, SnapshotFood>();
  private settingsCache: SnapshotSettings | null = null;

  constructor(private readonly config: ConfigService) {
    this.baseUrl = this.config.get<string>('catalog.url') ?? 'http://localhost:3012/api';
    this.timeoutMs = this.config.get<number>('catalog.timeoutMs') ?? 2000;
  }

  async onModuleInit() {
    this.logger.log(
      `Catalog client initialized (baseUrl: ${this.baseUrl}, timeout: ${this.timeoutMs}ms)`,
    );
  }

  private async fetchJson<T>(
    path: string,
    init?: RequestInit & { authorization?: string },
  ): Promise<T | null> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (init?.authorization) headers.Authorization = init.authorization;
      if (init?.body) headers['Content-Type'] = 'application/json';
      const res = await fetch(`${this.baseUrl}${path}`, {
        method: init?.method ?? 'GET',
        body: init?.body,
        signal: controller.signal,
        headers,
      });
      if (!res.ok) {
        this.logger.warn(`Catalog ${path} returned ${res.status}`);
        return null;
      }
      return (await res.json()) as T;
    } catch (err: any) {
      this.logger.debug(`Catalog ${path} unavailable: ${err.message}`);
      return null;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  handleMenuItemEvent(payload: MenuItemCreatedPayload | MenuItemUpdatedPayload) {
    const existing = this.foodCache.get(payload.foodId);
    const snapshot: SnapshotFood = {
      foodId: payload.foodId,
      name: payload.name ?? existing?.name ?? 'Unknown',
      price: String(payload.price ?? '0'),
      isAvailable: !!payload.isAvailable,
      categoryId: payload.categoryId ?? existing?.categoryId,
      categoryName: existing?.categoryName,
    };
    this.foodCache.set(payload.foodId, snapshot);
  }

  handleMenuItemDeleted(payload: MenuItemDeletedPayload) {
    this.foodCache.delete(payload.foodId);
  }

  handleMenuItemAvailabilityChanged(payload: MenuItemAvailabilityChangedPayload) {
    const existing = this.foodCache.get(payload.foodId);
    if (existing) {
      existing.isAvailable = payload.isAvailable;
      this.foodCache.set(payload.foodId, existing);
    }
  }

  handleSettingsChanged(payload: SettingsChangedPayload) {
    const existing = this.settingsCache ?? { ...DEFAULT_SETTINGS };
    if (payload.key === 'global') {
      const value = payload.value as Record<string, unknown> | undefined;
      if (value) {
        if (value.taxRate !== undefined) existing.taxRate = Number(value.taxRate);
        if (value.deliveryFee !== undefined) existing.deliveryFee = Number(value.deliveryFee);
        if (value.currency !== undefined) existing.currency = String(value.currency);
      }
    }
    this.settingsCache = existing;
  }

  async getFoodPrice(foodId: string): Promise<{
    foodId: string;
    name: string;
    unitPrice: string;
    isAvailable: boolean;
    categoryId?: string;
    categoryName?: string;
    fulfillmentType?: string;
    source: 'catalog' | 'snapshot';
  }> {
    const menuItem = await this.fetchJson<{
      id: string;
      name: string;
      price: number;
      isAvailable: boolean;
      categoryId?: string;
      category?: { id: string; name: string };
      fulfillmentType?: string;
    }>(`/menu/${foodId}`);

    if (menuItem) {
      const categoryId = menuItem.category?.id ?? menuItem.categoryId;
      const categoryName = menuItem.category?.name;
      const snapshot: SnapshotFood = {
        foodId: menuItem.id,
        name: menuItem.name,
        price: String(menuItem.price),
        isAvailable: menuItem.isAvailable,
        categoryId,
        categoryName,
        fulfillmentType: menuItem.fulfillmentType,
      };
      this.foodCache.set(foodId, snapshot);
      return {
        foodId: menuItem.id,
        name: menuItem.name,
        unitPrice: String(menuItem.price),
        isAvailable: snapshot.isAvailable,
        categoryId,
        categoryName,
        fulfillmentType: snapshot.fulfillmentType,
        source: 'catalog',
      };
    }

    const fallback = this.foodCache.get(foodId);
    if (fallback) {
      return {
        foodId: fallback.foodId,
        name: fallback.name,
        unitPrice: fallback.price,
        isAvailable: fallback.isAvailable,
        categoryId: fallback.categoryId,
        categoryName: fallback.categoryName,
        fulfillmentType: fallback.fulfillmentType,
        source: 'snapshot',
      };
    }

    throw new Error(`Unable to resolve price for food ${foodId}; catalog service unreachable and no snapshot cached`);
  }

  async getSettings(): Promise<SnapshotSettings> {
    if (this.settingsCache) {
      return this.settingsCache;
    }

    const globalSettings = await this.fetchJson<{
      taxRate: number;
      currency: string;
      deliveryFee: number;
      orderTypes: string[];
      deliveryEnabled?: boolean;
      dineInEnabled?: boolean;
      takeawayEnabled?: boolean;
      maxDeliveryDistanceKm?: number;
      minDeliveryOrderAmount?: number;
      restaurantLat?: number;
      restaurantLng?: number;
    }>('/settings');

    if (globalSettings) {
      const s: SnapshotSettings = {
        taxRate: globalSettings.taxRate,
        currency: globalSettings.currency,
        deliveryFee: globalSettings.deliveryFee,
        dineInEnabled: globalSettings.dineInEnabled ?? (globalSettings.orderTypes?.includes('DINE_IN') ?? true),
        takeawayEnabled: globalSettings.takeawayEnabled ?? (globalSettings.orderTypes?.includes('TAKEAWAY') ?? true),
        deliveryEnabled: globalSettings.deliveryEnabled ?? (globalSettings.orderTypes?.includes('DELIVERY') ?? true),
        maxDeliveryDistanceKm: globalSettings.maxDeliveryDistanceKm ?? 15,
        minDeliveryOrderAmount: globalSettings.minDeliveryOrderAmount ?? 0,
        restaurantLat: globalSettings.restaurantLat ?? DEFAULT_SETTINGS.restaurantLat,
        restaurantLng: globalSettings.restaurantLng ?? DEFAULT_SETTINGS.restaurantLng,
      };
      this.settingsCache = s;
      return s;
    }

    return { ...DEFAULT_SETTINGS };
  }

  async reserveQuantity(foodId: string, quantity: number) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const internalToken = process.env.INTERNAL_API_TOKEN;
      if (internalToken) headers['x-internal-token'] = internalToken;
      const res = await fetch(`${this.baseUrl}/menu/${foodId}/reserve`, {
        method: 'POST',
        body: JSON.stringify({ quantity }),
        signal: controller.signal,
        headers,
      });
      if (res.status === 409) {
        throw new ConflictException('Insufficient available quantity for a menu item');
      }
      if (res.status === 404) {
        throw new ConflictException('Menu item not found');
      }
      if (!res.ok) {
        throw new BadGatewayException(`Catalog reserve returned ${res.status}`);
      }
      return await res.json().catch(() => ({}));
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async releaseQuantity(foodId: string, quantity: number) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const internalToken = process.env.INTERNAL_API_TOKEN;
      if (internalToken) headers['x-internal-token'] = internalToken;
      const res = await fetch(`${this.baseUrl}/menu/${foodId}/release`, {
        method: 'POST',
        body: JSON.stringify({ quantity }),
        headers,
      });
      if (!res.ok) {
        this.logger.warn(`Catalog release for ${foodId} returned ${res.status}`);
      }
    } catch (err: any) {
      this.logger.warn(`Catalog release for ${foodId} failed: ${err.message}`);
    }
  }

  /**
   * Deduct ready-to-serve stock at order confirmation. Atomic guard in the
   * catalog prevents overselling; throws Conflict when stock is insufficient.
   */
  async deductStock(
    foodId: string,
    quantity: number,
    orderId: string,
    reason?: string,
  ) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const internalToken = process.env.INTERNAL_API_TOKEN;
    if (internalToken) headers['x-internal-token'] = internalToken;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(
        `${this.baseUrl}/menu/${foodId}/deduct-stock`,
        {
          method: 'PATCH',
          body: JSON.stringify({ quantity, orderId, reason }),
          signal: controller.signal,
          headers,
        },
      );
      if (res.status === 409) {
        throw new ConflictException('Insufficient stock for a ready-to-serve item');
      }
      if (!res.ok) {
        throw new BadGatewayException(`Catalog deduct-stock returned ${res.status}`);
      }
      return await res.json().catch(() => ({}));
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Restore ready-to-serve stock when an order is cancelled. Failures are
   * logged but not thrown so a cancelled order is not left half-processed.
   */
  async restoreStock(
    foodId: string,
    quantity: number,
    orderId: string,
    reason?: string,
  ) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const internalToken = process.env.INTERNAL_API_TOKEN;
      if (internalToken) headers['x-internal-token'] = internalToken;
      const res = await fetch(`${this.baseUrl}/menu/${foodId}/restore-stock`, {
        method: 'PATCH',
        body: JSON.stringify({ quantity, orderId, reason }),
        headers,
      });
      if (!res.ok) {
        this.logger.warn(
          `Catalog restore-stock for ${foodId} returned ${res.status}`,
        );
      }
    } catch (err: any) {
      this.logger.warn(`Catalog restore-stock for ${foodId} failed: ${err.message}`);
    }
  }

  async getTable(tableId: string) {
    return this.fetchJson<{ id: string; name: string; seats: number }>(
      `/tables/${tableId}`,
    );
  }

  /**
   * Mark a table occupied by a dine-in order, or release it when the order is
   * completed/cancelled. Catalog only releases when the caller still owns the
   * table, so a late release cannot free another order's table.
   */
  async setTableOccupancy(
    tableId: string,
    orderId: string,
    occupied: boolean,
  ): Promise<void> {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const internalToken = process.env.INTERNAL_API_TOKEN;
      if (internalToken) headers['x-internal-token'] = internalToken;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const res = await fetch(`${this.baseUrl}/tables/${tableId}/occupancy`, {
          method: 'PATCH',
          body: JSON.stringify({ orderId, occupied }),
          signal: controller.signal,
          headers,
        });
        if (!res.ok) {
          this.logger.warn(
            `Catalog table occupancy update for ${tableId} returned ${res.status}`,
          );
        }
      } finally {
        clearTimeout(timeoutId);
      }
    } catch (err: any) {
      this.logger.warn(`Catalog table occupancy update for ${tableId} failed: ${err.message}`);
    }
  }

  async getAvailableTables(partySize: number, atIso: string, durationMinutes: number) {
    return this.fetchJson<Array<{ id: string; name: string; seats: number }>>(
      `/tables/available?partySize=${encodeURIComponent(String(partySize))}&at=${encodeURIComponent(atIso)}&durationMinutes=${encodeURIComponent(String(durationMinutes))}`,
    );
  }

  async createReservation(
    data: Record<string, unknown>,
  ): Promise<{ id: string; tableId: string; tableName?: string }> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const internalToken = process.env.INTERNAL_API_TOKEN;
      if (internalToken) headers['x-internal-token'] = internalToken;
      const res = await fetch(`${this.baseUrl}/reservations`, {
        method: 'POST',
        body: JSON.stringify(data),
        signal: controller.signal,
        headers,
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { message?: string } | null;
        const message = body?.message ?? `Catalog could not reserve a table (${res.status})`;
        if (res.status === 409) throw new ConflictException(message);
        if (res.status === 400 || res.status === 404) throw new BadRequestException(message);
        throw new BadGatewayException(message);
      }
      return (await res.json()) as { id: string; tableId: string; tableName?: string };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async cancelReservation(reservationId: string) {
    try {
      const headers: Record<string, string> = {};
      const internalToken = process.env.INTERNAL_API_TOKEN;
      if (internalToken) headers['x-internal-token'] = internalToken;
      const res = await fetch(`${this.baseUrl}/reservations/${reservationId}`, {
        method: 'DELETE',
        headers,
      });
      if (!res.ok) {
        this.logger.warn(`Catalog reservation cancel for ${reservationId} returned ${res.status}`);
      }
    } catch (err: any) {
      this.logger.warn(`Catalog reservation cancel for ${reservationId} failed: ${err.message}`);
    }
  }

  async getDeliveryQuote(distanceKm: number, amount: number) {
    const quote = await this.fetchJson<{
      eligible: boolean;
      deliveryFee: number;
      reason?: string;
    }>(
      `/settings/delivery-quote?distanceKm=${encodeURIComponent(String(distanceKm))}&amount=${encodeURIComponent(String(amount))}`,
    );
    if (quote) return quote;
    const settings = this.settingsCache ?? DEFAULT_SETTINGS;
    return { eligible: true, deliveryFee: settings.deliveryFee };
  }
}
