import {
  Order,
  OrderItem,
  Payment,
  RestaurantTable,
  User,
  Address,
  Prisma,
} from '@prisma/client';
import { OrderStatus, OrderType } from '@prisma/client';

export type OrderRecord = Order & {
  items: (OrderItem & {})[];
  payment: Payment | null;
  table: RestaurantTable | null;
  customer?: Partial<User> | null;
  address?: Address | null;
  handoverStaff?: Partial<User> | null;
};

export const orderInclude = {
  items: true,
  payment: true,
  table: true,
  customer: {
    select: { id: true, fullName: true, phone: true, email: true },
  },
  address: true,
  handoverStaff: {
    select: { id: true, fullName: true },
  },
} as const;

export interface OrderItemLineResponse {
  id: string;
  foodId: string;
  name: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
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
  branchId: string;
  type: string;
  status: string;
  paymentStatus: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  partySize?: number;
  prepTimeMinutes?: number;
  table?: string;
  tableCapacity?: number;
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
  const subtotal = order.subtotal?.toString?.() ?? order.subtotal ?? '0';
  const deliveryFee = order.deliveryFee?.toString?.() ?? order.deliveryFee ?? '0';
  const tax = order.tax?.toString?.() ?? order.tax ?? '0';
  const total = order.total?.toString?.() ?? order.total ?? '0';

  return {
    id: orderCode(order.number),
    uuid: order.id,
    number: order.number,
    date: order.createdAt.toISOString(),
    branchId: order.branchId,
    type: toApiOrderType(order.type),
    status: toApiOrderStatus(order.status),
    paymentStatus: order.paymentStatus,
    customerId: order.customerId ?? undefined,
    customerName: order.customerName ?? 'Customer',
    customerPhone: order.customerPhone ?? undefined,
    partySize: order.partySize ?? undefined,
    prepTimeMinutes: order.prepTimeMinutes ?? undefined,
    table: order.table?.name ?? order.tableLabel ?? undefined,
    tableCapacity: order.table?.seats ?? undefined,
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
      unitPrice: item.unitPrice?.toString?.() ?? item.unitPrice ?? '0',
      lineTotal: item.unitPrice
        ? new Prisma.Decimal(item.unitPrice).mul(item.quantity).toString()
        : '0',
    })),
    handover: order.handoverAt
      ? {
          staffName: order.handoverStaff?.fullName ?? 'Staff',
          at: order.handoverAt.toISOString(),
          notes: order.handoverNotes ?? undefined,
        }
      : undefined,
    payment: {
      id: order.payment?.id,
      method: order.payment?.method ?? 'mobile',
      status: order.payment?.status ?? 'unpaid',
      paid: order.payment?.paid ?? false,
      provider: order.payment?.provider ?? undefined,
      transactionId: order.payment?.transactionId ?? undefined,
      txRef: order.payment?.txRef ?? undefined,
      checkoutUrl: order.payment?.checkoutUrl ?? order.payment?.paymentUrl ?? undefined,
    },
  };
};
