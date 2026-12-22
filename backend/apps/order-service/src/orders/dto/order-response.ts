import {
  Order,
  OrderItem,
  Prisma,
  OrderStatus,
  OrderType,
} from '@prisma/client-order';

export type OrderRecord = Order & {
  items: OrderItem[];
};

export const orderInclude = {
  items: true,
} as const;

export interface OrderItemLineResponse {
  id: string;
  foodId: string;
  name: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
  /** Fulfillment type snapshot: PREPARED (kitchen) or READY_TO_SERVE (waiter). */
  fulfillmentType?: string;
  /** Item-level fulfillment status: PENDING, PREPARING, READY, SERVED, CANCELLED. */
  status?: string;
}

export interface OrderPaymentResponse {
  id?: string;
  method: string;
  status: string;
  paid: boolean;
  provider?: string;
  transactionId?: string;
  txRef?: string;
  checkoutUrl?: string;
}

export interface OrderResponse {
  id: string;
  uuid: string;
  number: number;
  date: string;
  type: string;
  status: string;
  paymentStatus: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  partySize?: number;
  prepTimeMinutes?: number;
  table?: string;
  tableId?: string;
  tableLabel?: string;
  deliveryAddress?: string;
  deliveryDistanceKm?: string;
  deliveryAddressText?: string;
  pickupInstructions?: string;
  subtotal: string;
  deliveryFee: string;
  tax: string;
  total: string;
  heldUntil?: string;
  lines: OrderItemLineResponse[];
  handover?: {
    staffName: string;
    staffId?: string;
    at: string;
    notes?: string;
  };
  payment: OrderPaymentResponse;
}

export const orderCode = (number: number) => `ORD-${number}`;

export const toApiOrderType = (type: OrderType) => {
  if (type === OrderType.DINE_IN) return 'dine-in';
  if (type === OrderType.TAKEAWAY) return 'takeaway';
  return 'delivery';
};

export const toApiOrderStatus = (status: OrderStatus) => status.toLowerCase();

export const toOrderResponse = (order: OrderRecord): OrderResponse => {
  const subtotal = order.subtotal?.toString?.() ?? String(order.subtotal ?? '0');
  const deliveryFee =
    order.deliveryFee?.toString?.() ?? String(order.deliveryFee ?? '0');
  const tax = order.tax?.toString?.() ?? String(order.tax ?? '0');
  const total = order.total?.toString?.() ?? String(order.total ?? '0');
  const normalizedPaymentStatus = String(order.paymentStatus ?? 'PENDING').toLowerCase();

  return {
    id: orderCode(order.number),
    uuid: order.id,
    number: order.number,
    date: order.createdAt.toISOString(),
    type: toApiOrderType(order.type),
    status: toApiOrderStatus(order.status),
    paymentStatus: order.paymentStatus,
    customerId: order.customerId ?? undefined,
    customerName: order.customerName ?? 'Customer',
    customerPhone: order.customerPhone ?? undefined,
    partySize: order.partySize ?? undefined,
    prepTimeMinutes: order.prepTimeMinutes ?? undefined,
    table: order.tableLabel ?? undefined,
    tableId: order.tableId ?? undefined,
    tableLabel: order.tableLabel ?? undefined,
    deliveryAddress: order.deliveryAddressText ?? undefined,
    deliveryDistanceKm: order.deliveryDistanceKm?.toString?.() ?? undefined,
    deliveryAddressText: order.deliveryAddressText ?? undefined,
    pickupInstructions: order.pickupInstructions ?? undefined,
    subtotal,
    deliveryFee,
    tax,
    total,
    heldUntil: order.heldUntil?.toISOString?.() ?? undefined,
    lines: order.items.map((item) => ({
      id: item.id,
      foodId: item.foodId,
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice?.toString?.() ?? String(item.unitPrice ?? '0'),
      lineTotal: item.unitPrice
        ? new Prisma.Decimal(item.unitPrice).mul(item.quantity).toString()
        : '0',
      fulfillmentType: item.fulfillmentType,
      status: item.status,
    })),
    handover: order.handoverAt
      ? {
          staffName: order.handoverStaffId ?? 'Staff',
          staffId: order.handoverStaffId ?? undefined,
          at: order.handoverAt.toISOString(),
          notes: order.handoverNotes ?? undefined,
        }
      : undefined,
    payment: {
      id: order.paymentId ?? undefined,
      method: 'mobile',
      status: normalizedPaymentStatus,
      paid: normalizedPaymentStatus === 'paid',
    },
  };
};
