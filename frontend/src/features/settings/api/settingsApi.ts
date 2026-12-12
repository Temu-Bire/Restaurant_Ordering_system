import { api } from "../../../lib/apiClient";
import type { OrderType, PaymentMethod } from "../../orders/types";

export interface Settings {
  name: string;
  phone: string;
  address: string;
  currency: string;
  taxRate: number;
  orderTypes: OrderType[];
  deliveryFee: number;
  paymentMethods: PaymentMethod[];
  lowStockMinimum: number;
  maxDeliveryDistanceKm?: number | null;
  minDeliveryOrderAmount?: number | null;
  restaurantLat?: number | null;
  restaurantLng?: number | null;
  deliveryEnabled?: boolean;
  dineInEnabled?: boolean;
  takeawayEnabled?: boolean;
}

export interface UpdateSettingsInput {
  name?: string;
  phone?: string;
  address?: string;
  currency?: string;
  taxRate?: number;
  orderTypes?: OrderType[];
  deliveryFee?: number;
}

export async function getSettings(): Promise<Settings> {
  return api.catalog.get<Settings>("/settings", { auth: false });
}

export async function updateSettings(
  body: UpdateSettingsInput
): Promise<Settings> {
  return api.catalog.patch<Settings>("/settings", body);
}
