import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MenuItemAvailabilityChangedPayload,
  MenuItemCreatedPayload,
  MenuItemDeletedPayload,
  MenuItemUpdatedPayload,
  SettingsChangedPayload,
} from '@app/contracts/events.js';

/**
 * Authoritative menu/branch pricing client.
 *
 * Order service never trusts prices sent by the frontend. For every order it
 * fetches current food prices from the catalog service (HTTP with a short
 * timeout) and falls back to a local snapshot cache kept up to date via
 * menu.* / settings.changed events. Snapshots are immutable once stored on an
 * order, so historical orders are not affected by later price changes.
 */
interface SnapshotFood {
  foodId: string;
  name: string;
  price: string; // decimal string
  isAvailable: boolean;
  branchId: string | null;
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
}

@Injectable()
export class CatalogClient implements OnModuleInit {
  private readonly logger = new Logger(CatalogClient.name);
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  private readonly foodCache = new Map<string, SnapshotFood>();
  private readonly settingsCache = new Map<string, SnapshotSettings>();

  constructor(private readonly config: ConfigService) {
    this.baseUrl = this.config.get<string>('catalog.url') ?? 'http://localhost:3002';
    this.timeoutMs = this.config.get<number>('catalog.timeoutMs') ?? 2000;
  }

  async onModuleInit() {
    this.logger.log(
      `Catalog client initialized (baseUrl: ${this.baseUrl}, timeout: ${this.timeoutMs}ms)`,
    );
  }

  private async fetchJson<T>(path: string): Promise<T | null> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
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
    const snapshot: SnapshotFood = {
      foodId: payload.foodId,
      name: payload.name,
      price: String(payload.price ?? '0'),
      isAvailable: !!payload.isAvailable,
      branchId: payload.branchId ?? null,
    };
    const key = payload.branchId ? `${payload.branchId}:${payload.foodId}` : payload.foodId;
    this.foodCache.set(key, snapshot);
    this.logger.debug(`Snapshot updated for food ${payload.foodId} (branch ${payload.branchId ?? 'global'})`);
  }

  handleMenuItemDeleted(payload: MenuItemDeletedPayload) {
    const key = payload.branchId ? `${payload.branchId}:${payload.foodId}` : payload.foodId;
    this.foodCache.delete(key);
    this.logger.debug(`Snapshot removed for food ${payload.foodId} (branch ${payload.branchId ?? 'global'})`);
  }

  handleMenuItemAvailabilityChanged(payload: MenuItemAvailabilityChangedPayload) {
    const key = payload.branchId ? `${payload.branchId}:${payload.foodId}` : payload.foodId;
    const existing = this.foodCache.get(key);
    if (existing) {
      existing.isAvailable = payload.isAvailable;
      this.foodCache.set(key, existing);
    }
    this.logger.debug(`Availability changed for food ${payload.foodId} -> ${payload.isAvailable}`);
  }

  handleSettingsChanged(payload: SettingsChangedPayload) {
    const target = payload.branchId ?? 'global';
    const existing = this.settingsCache.get(target) ?? {
      taxRate: 15,
      currency: 'ETB',
      deliveryFee: 50,
      dineInEnabled: true,
      takeawayEnabled: true,
      deliveryEnabled: true,
      maxDeliveryDistanceKm: 15,
      minDeliveryOrderAmount: 0,
    };
    if (payload.key === 'global' || payload.key === 'branch') {
      const value = payload.value as Record<string, unknown> | undefined;
      if (value) {
        if (value.taxRate !== undefined) existing.taxRate = Number(value.taxRate);
        if (value.deliveryFee !== undefined) existing.deliveryFee = Number(value.deliveryFee);
        if (value.currency !== undefined) existing.currency = String(value.currency);
        if (value.dineInEnabled !== undefined) existing.dineInEnabled = Boolean(value.dineInEnabled);
        if (value.takeawayEnabled !== undefined) existing.takeawayEnabled = Boolean(value.takeawayEnabled);
        if (value.deliveryEnabled !== undefined) existing.deliveryEnabled = Boolean(value.deliveryEnabled);
        if (value.maxDeliveryDistanceKm !== undefined) existing.maxDeliveryDistanceKm = Number(value.maxDeliveryDistanceKm);
        if (value.minDeliveryOrderAmount !== undefined) existing.minDeliveryOrderAmount = Number(value.minDeliveryOrderAmount);
      }
    }
    this.settingsCache.set(target, existing);
  }

  async getFoodPrice(foodId: string, branchId: string | null): Promise<{
    foodId: string;
    name: string;
    unitPrice: string;
    isAvailable: boolean;
    source: 'catalog' | 'snapshot';
  }> {
    const branchKey = branchId ? `${branchId}:${foodId}` : null;
    const cached = branchKey ? this.foodCache.get(branchKey) : null;
    const globalCached = this.foodCache.get(foodId);

    const path = `/menu/${foodId}${branchId ? `?branchId=${encodeURIComponent(branchId)}` : ''}`;
    const menuItem = await this.fetchJson<{
      id: string;
      name: string;
      price: number;
      globalPrice: number;
      isAvailable: boolean;
      isManuallyAvailable: boolean;
      isStockOut: boolean;
    }>(path);

    if (menuItem) {
      const snapshot: SnapshotFood = {
        foodId: menuItem.id,
        name: menuItem.name,
        price: String(menuItem.price),
        isAvailable: menuItem.isAvailable && menuItem.isManuallyAvailable && !menuItem.isStockOut,
        branchId,
      };
      const key = branchId ? `${branchId}:${foodId}` : foodId;
      this.foodCache.set(key, snapshot);
      return {
        foodId: menuItem.id,
        name: menuItem.name,
        unitPrice: String(menuItem.price),
        isAvailable: snapshot.isAvailable,
        source: 'catalog',
      };
    }

    const fallback = cached ?? globalCached;
    if (fallback) {
      return {
        foodId: fallback.foodId,
        name: fallback.name,
        unitPrice: fallback.price,
        isAvailable: fallback.isAvailable,
        source: 'snapshot',
      };
    }

    throw new Error(`Unable to resolve price for food ${foodId}; catalog service unreachable and no snapshot cached`);
  }

  async getSettings(branchId: string | null): Promise<SnapshotSettings> {
    const target = branchId ?? 'global';
    const cached = this.settingsCache.get(target);
    if (cached) {
      return cached;
    }

    const branchSettings = branchId
      ? await this.fetchJson<{
          taxRate: number;
          deliveryFee: number;
          cashEnabled: boolean;
          cardEnabled: boolean;
          mobileEnabled: boolean;
        }>(`/settings/branch/${branchId}`)
      : null;

    if (branchSettings) {
      const s: SnapshotSettings = {
        taxRate: branchSettings.taxRate,
        currency: 'ETB',
        deliveryFee: branchSettings.deliveryFee,
        dineInEnabled: true,
        takeawayEnabled: true,
        deliveryEnabled: true,
        maxDeliveryDistanceKm: 15,
        minDeliveryOrderAmount: 0,
        ...branchSettings,
      };
      this.settingsCache.set(target, s);
      return s;
    }

    const globalSettings = await this.fetchJson<{
      taxRate: number;
      currency: string;
      deliveryFee: number;
      orderTypes: string[];
      dineInEnabled: boolean;
      takeawayEnabled: boolean;
      deliveryEnabled: boolean;
      maxDeliveryDistanceKm: number;
      minDeliveryOrderAmount: number;
    }>('/settings');

    if (globalSettings) {
      const s: SnapshotSettings = {
        taxRate: globalSettings.taxRate,
        currency: globalSettings.currency,
        deliveryFee: globalSettings.deliveryFee,
        dineInEnabled: globalSettings.dineInEnabled ?? true,
        takeawayEnabled: globalSettings.takeawayEnabled ?? true,
        deliveryEnabled: globalSettings.deliveryEnabled ?? true,
        maxDeliveryDistanceKm: globalSettings.maxDeliveryDistanceKm ?? 15,
        minDeliveryOrderAmount: globalSettings.minDeliveryOrderAmount ?? 0,
      };
      this.settingsCache.set(target, s);
      return s;
    }

    const fallback = this.settingsCache.get('global');
    if (fallback) {
      return fallback;
    }

    return {
      taxRate: 15,
      currency: 'ETB',
      deliveryFee: 50,
      dineInEnabled: true,
      takeawayEnabled: true,
      deliveryEnabled: true,
      maxDeliveryDistanceKm: 15,
      minDeliveryOrderAmount: 0,
    };
  }
}
