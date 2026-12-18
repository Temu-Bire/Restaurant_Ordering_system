import type { PaymentMethod } from "../../orders/types";

export interface Payment {
  id: string;
  receipt: string | null; // null until the payment is recorded as paid
  orderId: string;
  orderNumber?: number;
  amount: number;
  method: PaymentMethod;
  status?: string;
  paid: boolean;
  date: string; // ISO
}

export const paymentStatusOptions = [
  { value: "paid", label: "Paid" },
  { value: "unpaid", label: "Unpaid" },
];

export interface CashSession {
  id: string;
  openedById: string;
  closedById?: string | null;
  openedAt: string; // ISO
  closedAt?: string | null;
  openingFloat: number;
  closingFloat?: number | null;
  expectedCash?: number | null;
  actualCash?: number | null;
  variance?: number | null;
  status: "OPEN" | "CLOSED" | string;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CashSessionList {
  data: CashSession[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}