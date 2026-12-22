export interface DomainEvent<T = unknown> {
  id: string;
  type: string;
  version: number;
  occurredAt: string;
  correlationId: string;
  data: T;
}

export const EVENT_NAMES = {
  USER_REGISTERED: 'user.registered',
  USER_UPDATED: 'user.updated',
  USER_DISABLED: 'user.disabled',

  MENU_ITEM_CREATED: 'menu.item.created',
  MENU_ITEM_UPDATED: 'menu.item.updated',
  MENU_ITEM_DELETED: 'menu.item.deleted',
  MENU_ITEM_AVAILABILITY_CHANGED: 'menu.item.availability-changed',

  ORDER_PLACED: 'order.placed',
  ORDER_CONFIRMED: 'order.confirmed',
  ORDER_PREPARING: 'order.preparing',
  ORDER_CANCELLED: 'order.cancelled',
  ORDER_COMPLETED: 'order.completed',
  ORDER_READY: 'order.ready',
  ORDER_STATUS_CHANGED: 'order.status-changed',
  ORDER_ITEM_SERVED: 'order.item.served',

  TABLE_STATUS_CHANGED: 'table.status-changed',

  PAYMENT_REQUESTED: 'payment.requested',
  PAYMENT_SUCCEEDED: 'payment.succeeded',
  PAYMENT_FAILED: 'payment.failed',
  PAYMENT_REFUNDED: 'payment.refunded',

  KITCHEN_TICKET_CREATED: 'kitchen.ticket-created',
  KITCHEN_TICKET_READY: 'kitchen.ticket-ready',
  KITCHEN_PREPARATION_UPDATED: 'kitchen.preparation-updated',
  KITCHEN_TICKET_ITEM_STATUS_CHANGED: 'kitchen.ticket-item-status-changed',

  SETTINGS_CHANGED: 'settings.changed',
} as const;

export type EventName = (typeof EVENT_NAMES)[keyof typeof EVENT_NAMES];

export interface UserRegisteredPayload {
  userId: string;
  email: string;
  fullName: string;
  globalRole: string;
}

export interface UserUpdatedPayload {
  userId: string;
  email?: string;
  fullName?: string;
  phone?: string;
  avatarUrl?: string;
}

export interface UserDisabledPayload {
  userId: string;
  disabledBy: string;
  disabledAt: string;
}

export interface MenuItemCreatedPayload {
  foodId: string;
  name: string;
  description: string | null;
  price: string;
  imagePath: string | null;
  isAvailable: boolean;
  categoryId: string;
}

export interface MenuItemUpdatedPayload {
  foodId: string;
  name?: string;
  description?: string | null;
  price?: string;
  isAvailable?: boolean;
  categoryId?: string;
}

export interface MenuItemDeletedPayload {
  foodId: string;
}

export interface MenuItemAvailabilityChangedPayload {
  foodId: string;
  isAvailable: boolean;
}

export interface SettingsChangedPayload {
  key: string;
  value: unknown;
}

export interface OrderItemEventPayload {
  orderItemId: string;
  foodId: string;
  name: string;
  unitPrice: string;
  quantity: number;
  categoryId?: string;
  categoryName?: string;
  /** Fulfillment type snapshot so consumers (kitchen, waiter) can route without
   *  calling another service. Future product changes do not affect existing orders. */
  fulfillmentType?: 'PREPARED' | 'READY_TO_SERVE';
}

export interface OrderPlacedPayload {
  orderId: string;
  orderNumber: number;
  customerId: string;
  customerName: string;
  customerPhone: string;
  placedAt: string;
  type: string;
  status: string;
  subtotal: string;
  deliveryFee: string;
  tax: string;
  total: string;
  addressId?: string;
  deliveryAddressText?: string;
  deliveryDistanceKm?: string;
  tableId?: string;
  tableLabel?: string;
  partySize?: number;
  items: OrderItemEventPayload[];
}

export interface OrderConfirmedPayload {
  orderId: string;
  orderNumber: number;
  customerId: string;
  confirmedAt: string;
  items: OrderItemEventPayload[];
  prepTimeMinutes?: number;
}

export interface OrderPreparingPayload {
  orderId: string;
  orderNumber: number;
  customerId: string;
  preparingAt: string;
}

export interface OrderCancelledPayload {
  orderId: string;
  orderNumber: number;
  customerId: string;
  cancelledAt: string;
  reason?: string;
}

export interface OrderCompletedPayload {
  orderId: string;
  orderNumber: number;
  customerId: string;
  completedAt: string;
  total: string;
  deliveryFee?: string;
  type?: string;
}

export interface OrderReadyPayload {
  orderId: string;
  orderNumber: number;
  readyAt: string;
}

export interface OrderStatusChangedPayload {
  orderId: string;
  orderNumber: number;
  customerId: string;
  previousStatus: string;
  status: string;
  type: string;
  changedAt: string;
}

export interface TableStatusChangedPayload {
  tableId: string;
  tableName: string;
  status: string;
}

export interface PaymentRequestedPayload {
  paymentId: string;
  orderId: string;
  orderNumber: number;
  customerId: string;
  customerName: string;
  amount: string;
  currency: string;
  method: string;
  requestedAt: string;
}

export interface PaymentSucceededPayload {
  paymentId: string;
  orderId: string;
  orderNumber: number;
  customerId: string;
  amount: string;
  currency: string;
  method: string;
  transactionId?: string;
  succeededAt: string;
}

export interface PaymentFailedPayload {
  paymentId: string;
  orderId: string;
  orderNumber: number;
  customerId: string;
  amount: string;
  currency: string;
  method: string;
  reason: string;
  failedAt: string;
}

export interface PaymentRefundedPayload {
  paymentId: string;
  orderId: string;
  orderNumber: number;
  customerId: string;
  amount: string;
  currency: string;
  reason: string;
  refundedAt: string;
}

export interface KitchenTicketCreatedPayload {
  ticketId: string;
  orderId: string;
  orderNumber: number;
  tableLabel?: string;
  type: string;
  items: Array<{
    ticketItemId: string;
    foodId: string;
    name: string;
    quantity: number;
  }>;
  createdAt: string;
}

export interface KitchenTicketReadyPayload {
  ticketId: string;
  orderId: string;
  orderNumber: number;
  tableLabel?: string;
  type: string;
  items: Array<{
    ticketItemId: string;
    foodId: string;
    name: string;
    quantity: number;
  }>;
  readyAt: string;
}

export interface KitchenTicketItemStatusChangedPayload {
  ticketId: string;
  ticketItemId: string;
  status: string;
  changedAt: string;
}

export enum FulfillmentType {
  PREPARED = 'PREPARED',
  READY_TO_SERVE = 'READY_TO_SERVE',
}

export interface OrderItemServedPayload {
  orderId: string;
  orderNumber: number;
  orderItemId: string;
  foodId: string;
  name: string;
  quantity: number;
  fulfillmentType: 'PREPARED' | 'READY_TO_SERVE';
  servedBy: string;
  servedAt: string;
}

export interface OrderAllItemsServedPayload {
  orderId: string;
  orderNumber: number;
  customerId: string;
  servedAt: string;
}
