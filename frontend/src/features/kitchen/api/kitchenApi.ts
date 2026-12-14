import { api } from "../../../lib/apiClient";

export type TicketStatus = "PENDING" | "IN_PROGRESS" | "READY" | "SERVED" | "CANCELLED";
export type TicketItemStatus = "PENDING" | "IN_PROGRESS" | "READY" | "CANCELLED";
export type StationType =
  | "GRILL"
  | "FRYER"
  | "SALAD"
  | "DESSERT"
  | "DRINKS"
  | "PREP"
  | "PASTRY"
  | "GENERAL";

export interface TicketItem {
  id: string;
  ticketId: string;
  foodId: string;
  foodName: string;
  quantity: number;
  unitPrice: number;
  stationId: string | null;
  status: TicketItemStatus;
  modifiers: unknown;
  notes: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface KitchenTicket {
  id: string;
  orderId: string;
  orderNumber: number;
  tableId: string | null;
  tableNumber: number | null;
  status: TicketStatus;
  priority: number;
  notes: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: TicketItem[];
}

export interface KitchenStation {
  id: string;
  name: string;
  type: StationType;
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface Paginated<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

function unwrapList<T>(body: unknown): T[] {
  if (Array.isArray(body)) return body as T[];
  const page = body as Paginated<T> | undefined;
  return page?.data ?? [];
}

export async function listTickets(params?: {
  status?: TicketStatus;
  page?: number;
  limit?: number;
}): Promise<KitchenTicket[]> {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  const body = await api.kitchen.get<unknown>(`/tickets${suffix}`, { auth: true });
  return unwrapList<KitchenTicket>(body);
}

export async function getTicket(id: string): Promise<KitchenTicket> {
  return api.kitchen.get<KitchenTicket>(`/tickets/${id}`, { auth: true });
}

export async function listTicketsByStation(stationId: string): Promise<KitchenTicket[]> {
  const body = await api.kitchen.get<unknown>(`/tickets/station/${stationId}`, { auth: true });
  return unwrapList<KitchenTicket>(body);
}

export async function startTicket(id: string): Promise<KitchenTicket> {
  return api.kitchen.patch<KitchenTicket>(`/tickets/${id}/start`, undefined, { auth: true });
}

export async function completeTicket(id: string): Promise<KitchenTicket> {
  return api.kitchen.patch<KitchenTicket>(`/tickets/${id}/complete`, undefined, { auth: true });
}

export async function serveTicket(id: string): Promise<KitchenTicket> {
  return api.kitchen.patch<KitchenTicket>(`/tickets/${id}/serve`, undefined, { auth: true });
}

export async function cancelTicket(id: string): Promise<KitchenTicket> {
  return api.kitchen.patch<KitchenTicket>(`/tickets/${id}/cancel`, undefined, { auth: true });
}

export async function updateTicket(
  id: string,
  body: { status?: TicketStatus; priority?: number; notes?: string | null },
): Promise<KitchenTicket> {
  return api.kitchen.patch<KitchenTicket>(`/tickets/${id}`, body, { auth: true });
}

export async function startTicketItem(ticketId: string, itemId: string): Promise<TicketItem> {
  return api.kitchen.patch<TicketItem>(`/tickets/${ticketId}/items/${itemId}/start`, undefined, { auth: true });
}

export async function completeTicketItem(ticketId: string, itemId: string): Promise<TicketItem> {
  return api.kitchen.patch<TicketItem>(`/tickets/${ticketId}/items/${itemId}/complete`, undefined, { auth: true });
}

export async function cancelTicketItem(ticketId: string, itemId: string): Promise<TicketItem> {
  return api.kitchen.patch<TicketItem>(`/tickets/${ticketId}/items/${itemId}/cancel`, undefined, { auth: true });
}

export async function listStations(params?: { isActive?: boolean }): Promise<KitchenStation[]> {
  const qs = params?.isActive !== undefined ? `?isActive=${params.isActive}` : "";
  const body = await api.kitchen.get<unknown>(`/stations${qs}`, { auth: true });
  return unwrapList<KitchenStation>(body);
}

export async function createStation(body: {
  name: string;
  type?: StationType;
  displayOrder?: number;
}): Promise<KitchenStation> {
  return api.kitchen.post<KitchenStation>("/stations", body, { auth: true });
}

export async function updateStation(
  id: string,
  body: Partial<{ name: string; type: StationType; displayOrder: number; isActive: boolean }>,
): Promise<KitchenStation> {
  return api.kitchen.patch<KitchenStation>(`/stations/${id}`, body, { auth: true });
}

export async function deleteStation(id: string): Promise<void> {
  await api.kitchen.delete<void>(`/stations/${id}`, { auth: true });
}
