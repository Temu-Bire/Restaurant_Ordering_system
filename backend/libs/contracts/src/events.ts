/**
 * Domain Event Envelope
 * Standard structure for all domain events in the system
 */
export interface DomainEvent<T = unknown> {
  id: string; // Unique event ID (UUID)
  type: string; // Event type (e.g., 'user.registered', 'order.placed')
  version: number; // Event schema version for evolution
  occurredAt: Date; // When the event occurred
  branchId: string; // Branch where the event occurred (or DEFAULT_BRANCH_ID)
  correlationId?: string; // Correlation ID for tracing across services
  payload: T; // Event-specific payload
}

/**
 * Event names
 * Central registry of all domain event types
 */
export const EVENT_NAMES = {
  // User events
  USER_REGISTERED: 'user.registered',
  USER_UPDATED: 'user.updated',

  // Branch events
  BRANCH_CHANGED: 'branch.changed',

  // Menu events
  MENU_ITEM_CHANGED: 'menu.item-changed',

  // Order events
  ORDER_PLACED: 'order.placed',
  ORDER_CONFIRMED: 'order.confirmed',
  ORDER_CANCELLED: 'order.cancelled',
  ORDER_COMPLETED: 'order.completed',

  // Stock events
  STOCK_RESERVED: 'stock.reserved',
  STOCK_REJECTED: 'stock.rejected',
  STOCK_ITEM_OUT: 'stock.item-out',
  STOCK_ITEM_RESTORED: 'stock.item-restored',

  // Payment events
  PAYMENT_REQUESTED: 'payment.requested',
  PAYMENT_SUCCEEDED: 'payment.succeeded',
  PAYMENT_FAILED: 'payment.failed',
  PAYMENT_REFUNDED: 'payment.refunded',

  // Kitchen events
  KITCHEN_TICKET_READY: 'kitchen.ticket-ready',

  // Workforce events
  SHIFT_CLOCKED_IN: 'shift.clocked-in',
} as const;

/**
 * Event type names for type safety
 */
export type EventName = (typeof EVENT_NAMES)[keyof typeof EVENT_NAMES];

/**
 * User Registered Event Payload
 */
export interface UserRegisteredPayload {
  userId: string;
  email: string;
  fullName: string;
  role: string;
  branchId?: string;
}

/**
 * User Updated Event Payload
 */
export interface UserUpdatedPayload {
  userId: string;
  email?: string;
  fullName?: string;
  phone?: string;
  avatarUrl?: string;
  branchId?: string;
}

/**
 * Branch Changed Event Payload
 */
export interface BranchChangedPayload {
  branchId: string;
  name: string;
  address?: string;
  phone?: string;
  isActive: boolean;
}

/**
 * Menu Item Changed Event Payload
 */
export interface MenuItemChangedPayload {
  foodId: string;
  name: string;
  price: number;
  isAvailable: boolean;
  categoryId: string;
  branchId?: string;
}

/**
 * Order Placed Event Payload
 */
export interface OrderPlacedPayload {
  orderId: string;
  orderNumber: number;
  customerId: string;
  customerName: string;
  customerPhone: string;
  type: string; // DINE_IN, TAKEAWAY, DELIVERY
  status: string;
  subtotal: number;
  deliveryFee: number;
  tax: number;
  total: number;
  addressId?: string;
  deliveryAddressText?: string;
  deliveryDistanceKm?: number;
  tableId?: string;
  tableLabel?: string;
  partySize?: number;
  branchId: string;
  items: OrderItemPayload[];
}

/**
 * Order Item Payload (nested in Order events)
 */
export interface OrderItemPayload {
  orderItemId: string;
  foodId: string;
  name: string;
  unitPrice: number;
  quantity: number;
}

/**
 * Order Confirmed Event Payload
 */
export interface OrderConfirmedPayload {
  orderId: string;
  orderNumber: number;
  customerId: string;
  branchId: string;
  confirmedAt: Date;
  prepTimeMinutes?: number;
}

/**
 * Order Cancelled Event Payload
 */
export interface OrderCancelledPayload {
  orderId: string;
  orderNumber: number;
  customerId: string;
  branchId: string;
  cancelledAt: Date;
  reason?: string;
}

/**
 * Order Completed Event Payload
 */
export interface OrderCompletedPayload {
  orderId: string;
  orderNumber: number;
  customerId: string;
  branchId: string;
  completedAt: Date;
  total: number;
}

/**
 * Stock Reserved Event Payload
 */
export interface StockReservedPayload {
  reservationId: string;
  orderId: string;
  orderNumber: number;
  branchId: string;
  items: StockReservationItem[];
  reservedAt: Date;
}

/**
 * Stock Reservation Item Payload
 */
export interface StockReservationItem {
  ingredientId: string;
  ingredientName: string;
  quantityReserved: number;
  currentStock: number;
}

/**
 * Stock Rejected Event Payload
 */
export interface StockRejectedPayload {
  reservationId: string;
  orderId: string;
  orderNumber: number;
  branchId: string;
  reason: string;
  rejectedAt: Date;
}

/**
 * Stock Item Out Event Payload
 */
export interface StockItemOutPayload {
  ingredientId: string;
  ingredientName: string;
  branchId: string;
  currentStock: number;
  minimumStock: number;
  occurredAt: Date;
}

/**
 * Stock Item Restored Event Payload
 */
export interface StockItemRestoredPayload {
  ingredientId: string;
  ingredientName: string;
  branchId: string;
  previousStock: number;
  newStock: number;
  reason: string;
  occurredAt: Date;
}

/**
 * Payment Requested Event Payload
 */
export interface PaymentRequestedPayload {
  paymentId: string;
  orderId: string;
  orderNumber: number;
  customerId: string;
  customerName: string;
  amount: number;
  currency: string;
  method: string; // CASH, CARD, MOBILE
  branchId: string;
  requestedAt: Date;
}

/**
 * Payment Succeeded Event Payload
 */
export interface PaymentSucceededPayload {
  paymentId: string;
  orderId: string;
  orderNumber: number;
  customerId: string;
  amount: number;
  currency: string;
  method: string;
  transactionId?: string;
  branchId: string;
  succeededAt: Date;
}

/**
 * Payment Failed Event Payload
 */
export interface PaymentFailedPayload {
  paymentId: string;
  orderId: string;
  orderNumber: number;
  customerId: string;
  amount: number;
  currency: string;
  method: string;
  reason: string;
  branchId: string;
  failedAt: Date;
}

/**
 * Payment Refunded Event Payload
 */
export interface PaymentRefundedPayload {
  paymentId: string;
  orderId: string;
  orderNumber: number;
  customerId: string;
  amount: number;
  currency: string;
  reason: string;
  refundedAt: Date;
  branchId: string;
}

/**
 * Kitchen Ticket Ready Event Payload
 */
export interface KitchenTicketReadyPayload {
  ticketId: string;
  orderId: string;
  orderNumber: number;
  tableLabel?: string;
  type: string; // DINE_IN, TAKEAWAY, DELIVERY
  branchId: string;
  items: KitchenTicketItemPayload[];
  readyAt: Date;
}

/**
 * Kitchen Ticket Item Payload
 */
export interface KitchenTicketItemPayload {
  ticketItemId: string;
  foodId: string;
  name: string;
  quantity: number;
}

/**
 * Shift Clocked In Event Payload
 */
export interface ShiftClockedInPayload {
  timeClockEntryId: string;
  employeeId: string;
  employeeName: string;
  branchId: string;
  clockedInAt: Date;
  shiftId?: string;
}
