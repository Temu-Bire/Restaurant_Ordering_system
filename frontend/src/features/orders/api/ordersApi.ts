import { api } from "../../../lib/apiClient";
import type {
  Order,
  OrderLine,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentStatus,
} from "../types";

export interface CreateOrderInput {
  type: OrderType;
  tableId?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  table?: string;
  partySize?: number;
  addressId?: string;
  deliveryAddressText?: string;
  latitude?: number;
  longitude?: number;
  pickupInstructions?: string;
  paymentMethod: PaymentMethod;
  paymentProvider?: string;
  idempotencyKey?: string;
  items: { foodId: string; quantity: number }[];
}

export interface ListOrdersParams {
  page?: number;
  limit?: number;
  status?: string;
}

export interface PaginatedOrdersResponse {
  items: Order[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface VerifyPaymentResponse {
  success: boolean;
  outcome: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  payment: {
    id: string;
    receipt?: string;
    orderId: string;
    amount: number;
    method: PaymentMethod;
    status: PaymentStatus;
    paid: boolean;
    provider?: string;
    transactionId?: string;
    date: string;
  };
}

interface RawOrderLine {
  id?: string;
  foodId?: string;
  name: string;
  quantity: number;
  price?: number | string;
  unitPrice?: number | string;
  fulfillmentType?: string;
  status?: string;
  review?: OrderLine["review"];
}

interface RawOrder {
  id: string;
  uuid?: string;
  date: string;
  type: string;
  status: string;
  paymentStatus?: string;
  partySize?: number;
  prepTimeMinutes?: number;
  table?: string;
  tableId?: string;
  tableLabel?: string;
  tableCapacity?: number;
  customerName?: string;
  customerPhone?: string;
  deliveryAddress?: string;
  deliveryAddressText?: string;
  deliveryDistanceKm?: number | string;
  pickupInstructions?: string;
  subtotal?: number | string;
  deliveryFee?: number | string;
  tax?: number | string;
  total: number | string;
  lines?: RawOrderLine[];
  handover?: Order["handover"];
  payment?: {
    id?: string;
    method?: string;
    status?: string;
    paid?: boolean;
    provider?: string;
    transactionId?: string;
    txRef?: string;
    checkoutUrl?: string;
  };
}

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && !Number.isNaN(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallback;
}

function normalizeOrderType(rawType: string): OrderType {
  const normalized = rawType.trim().toLowerCase().replace(/_/g, "-");
  if (normalized === "takeaway") return "takeaway";
  if (normalized === "delivery") return "delivery";
  return "dine-in";
}

function normalizeOrderStatus(rawStatus: string): OrderStatus {
  return rawStatus.trim().toLowerCase().replace(/-/g, "_") as OrderStatus;
}

function normalizePaymentStatus(rawStatus?: string): PaymentStatus | undefined {
  if (!rawStatus) return undefined;
  return rawStatus.trim().toLowerCase() as PaymentStatus;
}

function normalizePaymentMethod(rawMethod?: string): PaymentMethod {
  const m = (rawMethod ?? "mobile").trim().toLowerCase();
  if (m === "cash" || m === "card" || m === "mobile") return m;
  return "mobile";
}

export function mapApiOrderToOrder(raw: RawOrder): Order {
  const paymentStatus = normalizePaymentStatus(
    raw.payment?.status ?? raw.paymentStatus
  );
  const paid = raw.payment?.paid ?? paymentStatus === "paid";

  return {
    id: raw.id,
    uuid: raw.uuid,
    date: raw.date,
    type: normalizeOrderType(raw.type),
    status: normalizeOrderStatus(raw.status),
    paymentStatus,
    partySize: raw.partySize,
    prepTimeMinutes: raw.prepTimeMinutes,
    table: raw.table ?? raw.tableLabel,
    tableCapacity: raw.tableCapacity,
    customerName: raw.customerName,
    customerPhone: raw.customerPhone,
    deliveryAddress: raw.deliveryAddress ?? raw.deliveryAddressText,
    deliveryDistanceKm:
      raw.deliveryDistanceKm !== undefined
        ? toNumber(raw.deliveryDistanceKm)
        : undefined,
    pickupInstructions: raw.pickupInstructions,
    subtotal: raw.subtotal !== undefined ? toNumber(raw.subtotal) : undefined,
    deliveryFee:
      raw.deliveryFee !== undefined ? toNumber(raw.deliveryFee) : undefined,
    tax: raw.tax !== undefined ? toNumber(raw.tax) : undefined,
    total: toNumber(raw.total),
    lines: (raw.lines ?? []).map((line) => ({
      id: line.id,
      foodId: line.foodId,
      name: line.name,
      quantity: line.quantity,
      price: toNumber(line.price ?? line.unitPrice),
      fulfillmentType: line.fulfillmentType as OrderLine["fulfillmentType"],
      status: line.status as OrderLine["status"],
      review: line.review,
    })),
    handover: raw.handover,
    payment: {
      id: raw.payment?.id,
      method: normalizePaymentMethod(raw.payment?.method),
      status: paymentStatus ?? (paid ? "paid" : "unpaid"),
      paid,
      provider: raw.payment?.provider,
      transactionId: raw.payment?.transactionId,
      txRef: raw.payment?.txRef,
      checkoutUrl: raw.payment?.checkoutUrl,
    },
  };
}

function toBackendOrderType(type: OrderType): "DINE_IN" | "TAKEAWAY" | "DELIVERY" {
  if (type === "takeaway") return "TAKEAWAY";
  if (type === "delivery") return "DELIVERY";
  return "DINE_IN";
}

export async function listOrdersPaginated(
  params?: ListOrdersParams
): Promise<PaginatedOrdersResponse> {
  const query = new URLSearchParams();
  if (params?.page !== undefined) query.set("page", String(params.page));
  if (params?.limit !== undefined) query.set("limit", String(params.limit));
  if (params?.status && params.status !== "all") {
    query.set("status", params.status);
  }

  const qs = query.toString();
  const res = await api.order.get<
    { items: RawOrder[]; total: number; page: number; pageSize: number; totalPages: number } | RawOrder[]
  >(`/orders${qs ? `?${qs}` : ""}`);

  if (Array.isArray(res)) {
    return {
      items: res.map(mapApiOrderToOrder),
      total: res.length,
      page: 1,
      pageSize: res.length || 20,
      totalPages: 1,
    };
  }

  return {
    items: (res.items ?? []).map(mapApiOrderToOrder),
    total: res.total ?? 0,
    page: res.page ?? 1,
    pageSize: res.pageSize ?? 20,
    totalPages: res.totalPages ?? 1,
  };
}

export async function listOrders(params?: ListOrdersParams): Promise<Order[]> {
  const res = await listOrdersPaginated({ limit: 100, ...params });
  return res.items;
}

export async function listMyOrders(): Promise<Order[]> {
  const res = await api.order.get<RawOrder[]>("/orders/mine");
  return (res ?? []).map(mapApiOrderToOrder);
}

export async function getOrder(id: string): Promise<Order> {
  const res = await api.order.get<RawOrder>(`/orders/${id}`);
  return mapApiOrderToOrder(res);
}

export async function createOrder(body: CreateOrderInput): Promise<Order> {
  const payload = {
    type: toBackendOrderType(body.type),
    ...(body.tableId ? { tableId: body.tableId } : {}),
    ...(body.customerId ? { customerId: body.customerId } : {}),
    ...(body.customerName ? { customerName: body.customerName } : {}),
    ...(body.customerPhone ? { customerPhone: body.customerPhone } : {}),
    ...(body.partySize !== undefined ? { partySize: body.partySize } : {}),
    ...(body.addressId ? { addressId: body.addressId } : {}),
    ...(body.deliveryAddressText
      ? { deliveryAddressText: body.deliveryAddressText }
      : {}),
    ...(body.latitude !== undefined ? { latitude: body.latitude } : {}),
    ...(body.longitude !== undefined ? { longitude: body.longitude } : {}),
    ...(body.pickupInstructions
      ? { pickupInstructions: body.pickupInstructions }
      : {}),
    ...(body.paymentMethod ? { paymentMethod: body.paymentMethod } : {}),
    ...(body.paymentProvider ? { paymentProvider: body.paymentProvider } : {}),
    ...(body.idempotencyKey ? { idempotencyKey: body.idempotencyKey } : {}),
    items: body.items,
  };

  const res = await api.order.post<RawOrder>("/orders", payload);
  return mapApiOrderToOrder(res);
}

export async function updateOrderStatus(
  id: string,
  status: OrderStatus
): Promise<Order> {
  const res = await api.order.patch<RawOrder>(`/orders/${id}/status`, { status });
  return mapApiOrderToOrder(res);
}

export async function handoverOrder(id: string, notes?: string): Promise<Order> {
  const res = await api.order.patch<RawOrder>(`/orders/${id}/handover`, { notes });
  return mapApiOrderToOrder(res);
}

export async function serveOrderItem(
  orderId: string,
  itemId: string,
): Promise<Order> {
  const res = await api.order.patch<RawOrder>(
    `/orders/${orderId}/items/${itemId}/serve`,
    {},
  );
  return mapApiOrderToOrder(res);
}

export async function cancelOrder(id: string): Promise<Order> {
  const res = await api.order.post<RawOrder>(`/orders/${id}/cancel`);
  return mapApiOrderToOrder(res);
}

export async function assignTable(id: string, tableId: string): Promise<Order> {
  const res = await api.order.patch<RawOrder>(`/orders/${id}/table`, { tableId });
  return mapApiOrderToOrder(res);
}

export async function cleanupExpiredHolds(): Promise<{ releasedTables: number }> {
  return api.order.post<{ releasedTables: number }>("/orders/cleanup-holds", undefined);
}

export async function initiatePayment(
  orderId: string,
  provider: string = "Telebirr"
) {
  return api.payment.post(`/payments/order/${orderId}/initiate`, { provider });
}

export async function verifyPayment(
  paymentIdOrOrderId: string,
  outcome: "SUCCESS" | "FAILED" | "CANCELLED" | "EXPIRED",
  transactionRef?: string
): Promise<VerifyPaymentResponse> {
  return api.payment.post<VerifyPaymentResponse>(
    `/payments/${paymentIdOrOrderId}/verify`,
    {
      outcome,
      transactionRef,
    }
  );
}

/**
 * Ask the server to resolve the payment with the provider. No client outcome
 * is sent, so this is safe to call when returning from a hosted checkout: an
 * unavailable provider leaves the payment pending instead of settling it.
 */
export async function verifyPaymentStatus(
  paymentIdOrOrderId: string,
  transactionRef?: string
): Promise<VerifyPaymentResponse> {
  return api.payment.post<VerifyPaymentResponse>(
    `/payments/${paymentIdOrOrderId}/verify`,
    transactionRef ? { transactionRef } : {}
  );
}
