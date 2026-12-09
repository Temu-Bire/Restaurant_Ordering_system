import { api } from "../../../lib/apiClient";

export interface Reservation {
  id: string;
  customerName: string;
  customerPhone: string;
  customerUserId?: string | null;
  branchId?: string | null;
  tableId?: string | null;
  partySize: number;
  reservationDate: string;
  reservationTime: string;
  status: "pending" | "confirmed" | "seated" | "completed" | "cancelled";
  specialRequests?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateReservationInput {
  customerName: string;
  customerPhone: string;
  tableId?: string;
  partySize: number;
  reservationDate: string;
  reservationTime: string;
  specialRequests?: string;
}

export interface UpdateReservationInput {
  customerName?: string;
  customerPhone?: string;
  tableId?: string;
  partySize?: number;
  reservationDate?: string;
  reservationTime?: string;
  status?: "pending" | "confirmed" | "seated" | "completed" | "cancelled";
  specialRequests?: string;
}

export async function listReservations(): Promise<Reservation[]> {
  return api.order.get<Reservation[]>("/reservations");
}

export async function getReservation(id: string): Promise<Reservation> {
  return api.order.get<Reservation>(`/reservations/${id}`);
}

export async function createReservation(
  data: CreateReservationInput
): Promise<Reservation> {
  return api.order.post<Reservation>("/reservations", data);
}

export async function updateReservation(
  id: string,
  data: UpdateReservationInput
): Promise<Reservation> {
  return api.order.patch<Reservation>(`/reservations/${id}`, data);
}

export async function cancelReservation(id: string): Promise<void> {
  await api.order.delete(`/reservations/${id}`);
}
