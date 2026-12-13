import { api } from "../../../lib/apiClient";

export type ReservationStatus =
  | "pending"
  | "confirmed"
  | "seated"
  | "completed"
  | "cancelled";

export interface Reservation {
  id: string;
  customerName: string;
  customerPhone: string;
  customerId?: string | null;
  customerUserId?: string | null;
  tableId: string;
  tableName?: string;
  partySize: number;
  reservationAt: string;
  reservationDate: string;
  reservationTime: string;
  durationMinutes: number;
  status: ReservationStatus;
  orderId?: string | null;
  notes?: string | null;
  specialRequests?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateReservationInput {
  customerName: string;
  customerPhone: string;
  tableId: string;
  partySize: number;
  reservationAt: string;
  durationMinutes?: number;
  specialRequests?: string;
}

export interface UpdateReservationInput {
  customerName?: string;
  customerPhone?: string;
  tableId?: string;
  partySize?: number;
  reservationAt?: string;
  durationMinutes?: number;
  status?: ReservationStatus;
  specialRequests?: string;
}

interface RawReservation {
  id: string;
  tableId: string;
  tableName?: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  partySize: number;
  reservationAt: string;
  durationMinutes: number;
  status: string;
  orderId?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

function mapReservation(raw: RawReservation): Reservation {
  const at = new Date(raw.reservationAt);
  return {
    id: raw.id,
    customerName: raw.customerName,
    customerPhone: raw.customerPhone ?? "",
    customerId: raw.customerId ?? null,
    customerUserId: raw.customerId ?? null,
    tableId: raw.tableId,
    tableName: raw.tableName,
    partySize: raw.partySize,
    reservationAt: raw.reservationAt,
    reservationDate: Number.isNaN(at.getTime())
      ? raw.reservationAt
      : at.toISOString().slice(0, 10),
    reservationTime: Number.isNaN(at.getTime())
      ? ""
      : at.toTimeString().slice(0, 5),
    durationMinutes: raw.durationMinutes,
    status: raw.status.toLowerCase() as ReservationStatus,
    orderId: raw.orderId ?? null,
    notes: raw.notes ?? null,
    specialRequests: raw.notes ?? null,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function toPayload(data: CreateReservationInput | UpdateReservationInput) {
  const { specialRequests, ...rest } = data as CreateReservationInput &
    UpdateReservationInput;
  const status = (data as UpdateReservationInput).status;
  return {
    ...rest,
    ...(status ? { status: status.toUpperCase() } : {}),
    ...(specialRequests ? { notes: specialRequests } : {}),
  };
}

export async function listReservations(): Promise<Reservation[]> {
  const raw = await api.catalog.get<RawReservation[]>("/reservations");
  return (raw ?? []).map(mapReservation);
}

export async function getReservation(id: string): Promise<Reservation> {
  const raw = await api.catalog.get<RawReservation>(`/reservations/${id}`);
  return mapReservation(raw);
}

export async function createReservation(
  data: CreateReservationInput
): Promise<Reservation> {
  const raw = await api.catalog.post<RawReservation>("/reservations", toPayload(data));
  return mapReservation(raw);
}

export async function updateReservation(
  id: string,
  data: UpdateReservationInput
): Promise<Reservation> {
  const raw = await api.catalog.patch<RawReservation>(
    `/reservations/${id}`,
    toPayload(data)
  );
  return mapReservation(raw);
}

export async function cancelReservation(id: string): Promise<void> {
  await api.catalog.delete(`/reservations/${id}`);
}
