import { api } from "../../../lib/apiClient";
import type { DeliveryConfig, DeliveryQuote, DeliveryQuoteRequest, DeliveryTier } from "../types";

export async function getDeliveryConfig(): Promise<DeliveryConfig> {
  return api.catalog.get<DeliveryConfig>("/delivery/config");
}

export async function updateDeliveryConfig(
  data: Partial<DeliveryConfig>
): Promise<DeliveryConfig> {
  return api.catalog.patch<DeliveryConfig>("/delivery/config", data);
}

export async function getDeliveryTiers(): Promise<DeliveryTier[]> {
  return api.catalog.get<DeliveryTier[]>("/delivery/tiers");
}

export async function createDeliveryTier(data: {
  minDistance: number;
  maxDistance: number;
  fee: number;
}): Promise<DeliveryTier> {
  return api.catalog.post<DeliveryTier>("/delivery/tiers", data);
}

export async function updateDeliveryTier(
  id: string,
  data: Partial<{ minDistance: number; maxDistance: number; fee: number }>
): Promise<DeliveryTier> {
  return api.catalog.patch<DeliveryTier>(`/delivery/tiers/${id}`, data);
}

export async function deleteDeliveryTier(id: string): Promise<void> {
  await api.catalog.delete(`/delivery/tiers/${id}`);
}

export async function getDeliveryQuote(
  req: DeliveryQuoteRequest
): Promise<DeliveryQuote> {
  return api.catalog.post<DeliveryQuote>("/delivery/quote", req);
}