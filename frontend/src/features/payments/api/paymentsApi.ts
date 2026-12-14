import { api } from "../../../lib/apiClient";
import type { CashSession, CashSessionList, Payment } from "../types";
import type { PaymentMethod } from "../../orders/types";

export async function listPayments(): Promise<Payment[]> {
  return api.payment.get<Payment[]>("/payments");
}

export async function recordPayment(body: {
  orderId: string;
  amount: number;
  method: PaymentMethod;
  paid: boolean;
}): Promise<Payment> {
  return api.payment.post<Payment>("/payments", body);
}

export async function refundPayment(
  paymentId: string,
  reason: string
): Promise<Payment> {
  return api.payment.post<Payment>(`/payments/${paymentId}/refund`, { reason });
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