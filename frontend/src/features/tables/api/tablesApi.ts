import { api } from "../../../lib/apiClient";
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

export async function listTables(): Promise<RestaurantTable[]> {
  const raw = await api.catalog.get<RawTable[]>("/tables", { auth: false });
  return (raw ?? []).map(mapTable);
}

export async function listAvailableTables(partySize: number): Promise<RestaurantTable[]> {
  const raw = await api.catalog.get<RawTable[]>(
    `/tables/available?partySize=${encodeURIComponent(String(partySize))}`,
    { auth: false },
  );
  return (raw ?? []).map(mapTable);
}

export async function createTable(
  input: { name: string; seats: number; section?: string; status?: TableStatus } | string,
  seatsArg?: number
): Promise<RestaurantTable> {
  const payload =
    typeof input === "string" ? { name: input, seats: seatsArg ?? 4 } : input;
  const raw = await api.catalog.post<RawTable>("/tables", payload);
  return mapTable(raw);
}

export async function updateTable(
  id: string,
  input:
    | { name: string; seats?: number; section?: string; status?: TableStatus }
    | string,
  seatsArg?: number
): Promise<RestaurantTable> {
  const payload = typeof input === "string" ? { name: input, seats: seatsArg } : input;
  const raw = await api.catalog.patch<RawTable>(`/tables/${id}`, payload);
  return mapTable(raw);
}

export async function updateTableStatus(
  id: string,
  status: TableStatus
): Promise<RestaurantTable> {
  const raw = await api.catalog.patch<RawTable>(`/tables/${id}/status`, { status });
  return mapTable(raw);
}

export async function deleteTable(id: string): Promise<void> {
  await api.catalog.delete(`/tables/${id}`);
}
