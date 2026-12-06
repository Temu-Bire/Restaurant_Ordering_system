import { api } from "../../../lib/apiClient";
import type { CreateAddressInput, DeliveryAddress } from "../types";

export async function listAddresses(): Promise<DeliveryAddress[]> {
  return api.identity.get<DeliveryAddress[]>("/addresses");
}

export async function createAddress(data: CreateAddressInput): Promise<DeliveryAddress> {
  return api.identity.post<DeliveryAddress>("/addresses", data);
}

export async function updateAddress(
  id: string,
  data: Partial<CreateAddressInput>
): Promise<DeliveryAddress> {
  return api.identity.patch<DeliveryAddress>(`/addresses/${id}`, data);
}

export async function deleteAddress(id: string): Promise<void> {
  await api.identity.delete(`/addresses/${id}`);
}

export async function setDefaultAddress(id: string): Promise<DeliveryAddress> {
  return api.identity.patch<DeliveryAddress>(`/addresses/${id}/default`, {});
}