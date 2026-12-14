import { api } from "../../../lib/apiClient";
import type { Payment } from "../types";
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