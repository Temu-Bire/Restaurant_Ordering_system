import { api } from "../../../lib/apiClient";
import { getUserBranchId } from "../../../lib/session";
import type { RestaurantTable, TableStatus } from "../types";

interface RawTable {
  id: string;
  name: string;
  seats: number;
  status: string;
  section?: string;
  activeOrderId?: string;
}

function mapTable(raw: RawTable): RestaurantTable {
  return {
    id: raw.id,
    name: raw.name,
    seats: raw.seats,
    status: raw.status.toLowerCase() as RestaurantTable["status"],
    section: raw.section,
    activeOrderId: raw.activeOrderId,
  };
}

export async function listTables(branchId?: string | null): Promise<RestaurantTable[]> {
  const resolvedBranchId = branchId ?? getUserBranchId() ?? undefined;
  const qs = resolvedBranchId
    ? `?branchId=${encodeURIComponent(resolvedBranchId)}`
    : "";
  const raw = await api.order.get<RawTable[]>(`/tables${qs}`, {
    auth: false,
    branchId: resolvedBranchId,
  });
  return (raw ?? []).map(mapTable);
}

export async function createTable(
  input:
    | { name: string; seats: number; section?: string; status?: TableStatus; branchId?: string }
    | string,
  seatsArg?: number,
  branchIdArg?: string
): Promise<RestaurantTable> {
  const rawInput =
    typeof input === "string"
      ? { name: input, seats: seatsArg ?? 4, branchId: branchIdArg }
      : input;
  const resolvedBranchId =
    rawInput.branchId ?? branchIdArg ?? getUserBranchId() ?? undefined;
  const { branchId: _b, ...payload } = rawInput;

  const raw = await api.order.post<RawTable>("/tables", payload, {
    branchId: resolvedBranchId,
  });
  return mapTable(raw);
}

export async function updateTable(
  id: string,
  input:
    | { name: string; seats?: number; section?: string; status?: TableStatus; branchId?: string }
    | string,
  seatsArg?: number,
  branchIdArg?: string
): Promise<RestaurantTable> {
  const rawInput =
    typeof input === "string"
      ? { name: input, seats: seatsArg, branchId: branchIdArg }
      : input;
  const resolvedBranchId =
    rawInput.branchId ?? branchIdArg ?? getUserBranchId() ?? undefined;
  const { branchId: _b, ...payload } = rawInput;

  const raw = await api.order.patch<RawTable>(`/tables/${id}`, payload, {
    branchId: resolvedBranchId,
  });
  return mapTable(raw);
}

export async function updateTableStatus(
  id: string,
  status: TableStatus,
  branchId?: string | null
): Promise<RestaurantTable> {
  const resolvedBranchId = branchId ?? getUserBranchId() ?? undefined;
  const raw = await api.order.patch<RawTable>(
    `/tables/${id}/status`,
    { status },
    { branchId: resolvedBranchId }
  );
  return mapTable(raw);
}

export async function deleteTable(
  id: string,
  branchId?: string | null
): Promise<void> {
  const resolvedBranchId = branchId ?? getUserBranchId() ?? undefined;
  await api.order.delete(`/tables/${id}`, { branchId: resolvedBranchId });
}
