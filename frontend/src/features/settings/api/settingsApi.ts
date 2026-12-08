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

export interface BranchSettings {
  id: string;
  branchId: string;
  taxRate: number;
  deliveryFee: number;
  cashEnabled: boolean;
  cardEnabled: boolean;
  mobileEnabled: boolean;
  updatedAt: string;
}

export interface UpdateBranchSettingsInput {
  taxRate?: number;
  deliveryFee?: number;
  cashEnabled?: boolean;
  cardEnabled?: boolean;
  mobileEnabled?: boolean;
}

export async function getSettings(): Promise<Settings> {
  return api.catalog.get<Settings>("/settings", { auth: false });
}

export async function updateSettings(
  body: UpdateSettingsInput
): Promise<Settings> {
  return api.catalog.patch<Settings>("/settings", body);
}

export async function getBranchSettings(
  branchId: string
): Promise<BranchSettings> {
  return api.catalog.get<BranchSettings>(`/settings/branch/${branchId}`, {
    auth: false,
  });
}

export async function updateBranchSettings(
  branchId: string,
  body: UpdateBranchSettingsInput
): Promise<BranchSettings> {
  return api.catalog.patch<BranchSettings>(
    `/settings/branch/${branchId}`,
    body
  );
}
