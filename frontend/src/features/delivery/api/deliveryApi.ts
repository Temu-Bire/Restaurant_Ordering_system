import { api } from "../../../lib/apiClient";
import { getUserBranchId } from "../../../lib/session";
import type {
  DeliveryConfig,
  DeliveryQuote,
  DeliveryQuoteRequest,
  DeliveryTier,
} from "../types";

export async function getDeliveryConfig(
  branchId?: string | null
): Promise<DeliveryConfig> {
  const resolvedBranchId = branchId ?? getUserBranchId() ?? undefined;
  const qs = resolvedBranchId
    ? `?branchId=${encodeURIComponent(resolvedBranchId)}`
    : "";
  return api.order.get<DeliveryConfig>(`/delivery/config${qs}`, {
    auth: false,
    branchId: resolvedBranchId,
  });
}

export async function updateDeliveryConfig(
  data: Partial<DeliveryConfig>,
  branchId?: string | null
): Promise<DeliveryConfig> {
  const resolvedBranchId = branchId ?? getUserBranchId() ?? undefined;
  return api.order.patch<DeliveryConfig>("/delivery/config", data, {
    branchId: resolvedBranchId,
  });
}

export async function getDeliveryTiers(
  branchId?: string | null
): Promise<DeliveryTier[]> {
  const resolvedBranchId = branchId ?? getUserBranchId() ?? undefined;
  const qs = resolvedBranchId
    ? `?branchId=${encodeURIComponent(resolvedBranchId)}`
    : "";
  return api.order.get<DeliveryTier[]>(`/delivery/tiers${qs}`, {
    auth: false,
    branchId: resolvedBranchId,
  });
}

export async function createDeliveryTier(
  data: { minDistance: number; maxDistance: number; fee: number },
  branchId?: string | null
): Promise<DeliveryTier> {
  const resolvedBranchId = branchId ?? getUserBranchId() ?? undefined;
  return api.order.post<DeliveryTier>("/delivery/tiers", data, {
    branchId: resolvedBranchId,
  });
}

export async function updateDeliveryTier(
  id: string,
  data: Partial<{ minDistance: number; maxDistance: number; fee: number }>,
  branchId?: string | null
): Promise<DeliveryTier> {
  const resolvedBranchId = branchId ?? getUserBranchId() ?? undefined;
  return api.order.patch<DeliveryTier>(`/delivery/tiers/${id}`, data, {
    branchId: resolvedBranchId,
  });
}

export async function deleteDeliveryTier(
  id: string,
  branchId?: string | null
): Promise<void> {
  const resolvedBranchId = branchId ?? getUserBranchId() ?? undefined;
  await api.order.delete(`/delivery/tiers/${id}`, {
    branchId: resolvedBranchId,
  });
}

export async function getDeliveryQuote(
  req: DeliveryQuoteRequest,
  branchId?: string | null
): Promise<DeliveryQuote> {
  const resolvedBranchId = branchId ?? getUserBranchId() ?? undefined;
  return api.order.post<DeliveryQuote>("/delivery/quote", req, {
    auth: false,
    branchId: resolvedBranchId,
  });
}
