import { api } from "../../../lib/apiClient";
import type { CashSession, CashSessionList, Payment } from "../types";
import type { PaymentMethod } from "../../orders/types";

interface RawPayment {
  id: string;
  receipt?: string | null;
  orderId: string;
  orderNumber?: number | null;
  amount: number | string;
  method?: string;
  status?: string;
  paid: boolean;
  createdAt?: string;
  date?: string;
}

interface PaginatedPaymentsResponse {
  data: RawPayment[];
  meta?: { page: number; limit: number; total: number; totalPages: number };
}

function normalizeMethod(raw?: string): PaymentMethod {
  const m = String(raw ?? "cash").trim().toLowerCase();
  if (m === "card" || m === "mobile" || m === "cash") return m;
  return "mobile";
}

function mapPayment(raw: RawPayment): Payment {
  return {
    id: raw.id,
    receipt: raw.receipt ?? null,
    orderId: raw.orderId,
    orderNumber: raw.orderNumber ?? undefined,
    amount: Number(raw.amount ?? 0),
    method: normalizeMethod(raw.method),
    status: raw.status,
    paid: Boolean(raw.paid),
    date: raw.date ?? raw.createdAt ?? new Date().toISOString(),
  };
}

export async function listPayments(limit = 100): Promise<Payment[]> {
  const res = await api.payment.get<PaginatedPaymentsResponse | RawPayment[]>(
    `/payments?limit=${limit}`
  );
  const rows = Array.isArray(res) ? res : (res?.data ?? []);
  return rows.map(mapPayment);
}

export async function recordPayment(body: {
  orderId: string;
  amount: number;
  method: PaymentMethod;
  paid: boolean;
}): Promise<Payment> {
  const res = await api.payment.post<RawPayment>("/payments", body);
  return mapPayment(res);
}

export async function refundPayment(
  paymentId: string,
  reason: string
): Promise<Payment> {
  const res = await api.payment.post<RawPayment>(`/payments/${paymentId}/refund`, { reason });
  return mapPayment(res);
}

export async function getOpenCashSession(): Promise<CashSession | null> {
  return api.payment.get<CashSession | null>("/cash-sessions/open");
}

export async function listCashSessions(
  status?: string,
  limit = 5
): Promise<CashSessionList> {
  const query = new URLSearchParams({ limit: String(limit), page: "1" });
  if (status) query.set("status", status);
  return api.payment.get<CashSessionList>(`/cash-sessions?${query.toString()}`);
}

export async function openCashSession(body: {
  openingFloat: number;
  notes?: string;
}): Promise<CashSession> {
  return api.payment.post<CashSession>("/cash-sessions", body);
}

export async function closeCashSession(
  id: string,
  body: { closingFloat: number; notes?: string }
): Promise<CashSession> {
  return api.payment.patch<CashSession>(`/cash-sessions/${id}/close`, body);
}
