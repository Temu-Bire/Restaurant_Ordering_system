/**
 * Domain Event Envelope
 * Standard structure for all domain events in the system.
 *
 * Every event carries all fields its consumers need.
 * - occurredAt is an ISO 8601 string.
 * - branchId is null for global events (not branch-scoped).
 * - Money values are decimal strings (e.g., "12.50"), never floats.
 */
export interface DomainEvent<T = unknown> {
  id: string; // Unique event ID (UUID)
  type: string; // Event type (e.g., 'order.placed', 'user.registered')
  version: number; // Event schema version for evolution
  occurredAt: string; // ISO 8601 timestamp when the event occurred
  correlationId: string; // Correlation ID for tracing across services
  branchId: string | null; // Branch where the event occurred (null if global)
  data: T; // Event-specific payload
}

/**
 * Event names
 * Central registry of all domain event types.
 */
export const EVENT_NAMES = {
  // User events (identity-service)
  USER_REGISTERED: 'user.registered',
  USER_UPDATED: 'user.updated',
  USER_DISABLED: 'user.disabled',
  USER_BRANCH_MEMBERSHIP_CHANGED: 'user.branch-membership-changed',

  // Branch events (catalog-service)
  BRANCH_CREATED: 'branch.created',
  BRANCH_UPDATED: 'branch.updated',
  BRANCH_DELETED: 'branch.deleted',

  // Menu events (catalog-service)
  MENU_ITEM_CREATED: 'menu.item.created',
  MENU_ITEM_UPDATED: 'menu.item.updated',
  MENU_ITEM_DELETED: 'menu.item.deleted',
  MENU_ITEM_AVAILABILITY_CHANGED: 'menu.item.availability-changed',

  // Order events (order-service)
  ORDER_PLACED: 'order.placed',
  ORDER_CONFIRMED: 'order.confirmed',
  ORDER_CANCELLED: 'order.cancelled',
  ORDER_COMPLETED: 'order.completed',
  ORDER_READY: 'order.ready',

  // Table events (order-service)
  TABLE_STATUS_CHANGED: 'table.status-changed',

  // Reservation events (order-service)
  RESERVATION_CREATED: 'reservation.created',
  RESERVATION_CANCELLED: 'reservation.cancelled',

  // Stock events (inventory-service)
  STOCK_RESERVED: 'stock.reserved',
  STOCK_RESERVATION_RELEASED: 'stock.reservation-released',
  STOCK_DEDUCTED: 'stock.deducted',
  STOCK_REJECTED: 'stock.rejected',
  STOCK_ITEM_OUT: 'stock.item-out',
  STOCK_ITEM_RESTORED: 'stock.item-restored',
  STOCK_LOW: 'stock.low',

  // Payment events (payment-service)
  PAYMENT_REQUESTED: 'payment.requested',
  PAYMENT_SUCCEEDED: 'payment.succeeded',
  PAYMENT_FAILED: 'payment.failed',
  PAYMENT_REFUNDED: 'payment.refunded',

  // Kitchen events (kitchen-service)
  KITCHEN_TICKET_CREATED: 'kitchen.ticket-created',
  KITCHEN_TICKET_READY: 'kitchen.ticket-ready',
  KITCHEN_TICKET_ITEM_STATUS_CHANGED: 'kitchen.ticket-item-status-changed',

  // Review events (engagement-service)
  REVIEW_CREATED: 'review.created',
  REVIEW_UPDATED: 'review.updated',
  REVIEW_DELETED: 'review.deleted',
  REVIEW_MODERATED: 'review.moderated',

  // Notification events (notification-service)
  NOTIFICATION_SENT: 'notification.sent',
  NOTIFICATION_FAILED: 'notification.failed',

  // Workforce events (workforce-service)
  SHIFT_CLOCKED_IN: 'shift.clocked-in',
  SHIFT_CLOCKED_OUT: 'shift.clocked-out',

  // Settings events (catalog-service)
  SETTINGS_CHANGED: 'settings.changed',
} as const;

/**
 * Event type names for type safety
 */
export type EventName = (typeof EVENT_NAMES)[keyof typeof EVENT_NAMES];

// ============================================================================
// Identity Service Event Payloads
// ============================================================================

export interface UserRegisteredPayload {
  userId: string;
  email: string;
  fullName: string;
  globalRole: string;
  branchMemberships: Array<{ branchId: string; role: string; isDefault: boolean }>;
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

export interface UserBranchMembershipChangedPayload {
  userId: string;
  branchId: string;
  role: string;
  isDefault: boolean;
  action: 'added' | 'removed' | 'updated';
}

// ============================================================================
// Catalog Service Event Payloads
// ============================================================================

export interface BranchCreatedPayload {
  branchId: string;
  name: string;
  address: string;
  phone: string;
  isActive: boolean;
}

export interface BranchUpdatedPayload {
  branchId: string;
  name?: string;
  address?: string;
  phone?: string;
  isActive?: boolean;
}

export interface BranchDeletedPayload {
  branchId: string;
}

export interface MenuItemCreatedPayload {
  foodId: string;
  name: string;
  description: string | null;
  price: string; // decimal string
  imagePath: string | null;
  isAvailable: boolean;
  categoryId: string;
  branchId: string | null; // null = global, branchId = branch-specific
}

export interface MenuItemUpdatedPayload {
  foodId: string;
  name?: string;
  description?: string | null;
  price?: string; // decimal string
  isAvailable?: boolean;
  categoryId?: string;
  branchId: string | null;
}

export interface MenuItemDeletedPayload {
  foodId: string;
  branchId: string | null;
}

export interface MenuItemAvailabilityChangedPayload {
  foodId: string;
  isAvailable: boolean;
  branchId: string | null;
}

export interface SettingsChangedPayload {
  key: string;
  value: string | number | boolean;
  branchId: string | null;
}

// ============================================================================
// Order Service Event Payloads
// ============================================================================

export interface OrderItemEventPayload {
  orderItemId: string;
  foodId: string;
  name: string;
  unitPrice: string; // decimal string
  quantity: number;
}

export interface OrderPlacedPayload {
  orderId: string;
  orderNumber: number;
  customerId: string;
  customerName: string;
  customerPhone: string;
  type: string; // DINE_IN, TAKEAWAY, DELIVERY
  status: string;
  subtotal: string; // decimal string
  deliveryFee: string; // decimal string
  tax: string; // decimal string
  total: string; // decimal string
  addressId?: string;
  deliveryAddressText?: string;
  deliveryDistanceKm?: string; // decimal string
  tableId?: string;
  tableLabel?: string;
  partySize?: number;
  branchId: string;
  items: OrderItemEventPayload[];
}

export interface OrderConfirmedPayload {
  orderId: string;
  orderNumber: number;
  customerId: string;
  branchId: string;
  confirmedAt: string;
  items: OrderItemEventPayload[]; // order.confirmed includes items
  prepTimeMinutes?: number;
}

export interface OrderCancelledPayload {
  orderId: string;
  orderNumber: number;
  customerId: string;
  branchId: string;
  cancelledAt: string;
  reason?: string;
}

export interface OrderCompletedPayload {
  orderId: string;
  orderNumber: number;
  customerId: string;
  branchId: string;
  completedAt: string;
  total: string; // decimal string
}

export interface OrderReadyPayload {
  orderId: string;
  orderNumber: number;
  branchId: string;
  readyAt: string;
}

export interface TableStatusChangedPayload {
  tableId: string;
  tableName: string;
  status: string; // FREE, OCCUPIED, RESERVED, AVAILABLE, CLEANING
  branchId: string;
}

export interface ReservationCreatedPayload {
  reservationId: string;
  orderId?: string;
  tableId: string;
  customerId: string;
  customerName: string;
  partySize: number;
  reservationAt: string;
  branchId: string;
}

export interface ReservationCancelledPayload {
  reservationId: string;
  tableId: string;
  branchId: string;
  cancelledAt: string;
}

// ============================================================================
// Inventory Service Event Payloads
// ============================================================================

export interface StockReservationItemPayload {
  ingredientId: string;
  ingredientName: string;
  quantityReserved: string; // decimal string
}

export interface StockReservedPayload {
  reservationId: string;
  orderId: string;
  orderNumber: number;
  branchId: string;
  items: StockReservationItemPayload[];
  reservedAt: string;
  expiresAt: string; // 15-minute soft reserve timeout
}

export interface StockReservationReleasedPayload {
  reservationId: string;
  orderId: string;
  orderNumber: number;
  branchId: string;
  releasedAt: string;
}

export interface StockDeductedPayload {
  orderId: string;
  orderNumber: number;
  branchId: string;
  items: StockReservationItemPayload[];
  deductedAt: string;
}

export interface StockRejectedPayload {
  reservationId: string;
  orderId: string;
  orderNumber: number;
  branchId: string;
  reason: string;
  rejectedAt: string;
}

export interface StockItemOutPayload {
  ingredientId: string;
  ingredientName: string;
  branchId: string;
  currentStock: string; // decimal string
  minimumStock: string; // decimal string
  occurredAt: string;
}

export interface StockItemRestoredPayload {
  ingredientId: string;
  ingredientName: string;
  branchId: string;
  previousStock: string; // decimal string
  newStock: string; // decimal string
  reason: string;
  occurredAt: string;
}

export interface StockItemLowPayload {
  ingredientId: string;
  ingredientName: string;
  branchId: string;
  currentStock: string; // decimal string
  minimumStock: string; // decimal string
  occurredAt: string;
}

// ============================================================================
// Payment Service Event Payloads
// ============================================================================

export interface PaymentRequestedPayload {
  paymentId: string;
  orderId: string;
  orderNumber: number;
  customerId: string;
  customerName: string;
  amount: string; // decimal string
  currency: string;
  method: string; // CASH, CARD, MOBILE
  branchId: string; // payment data includes branchId
  requestedAt: string;
}

export interface PaymentSucceededPayload {
  paymentId: string;
  orderId: string;
  orderNumber: number;
  customerId: string;
  amount: string; // decimal string
  currency: string;
  method: string;
  transactionId?: string;
  branchId: string; // payment data includes branchId
  succeededAt: string;
}

export interface PaymentFailedPayload {
  paymentId: string;
  orderId: string;
  orderNumber: number;
  customerId: string;
  amount: string; // decimal string
  currency: string;
  method: string;
  reason: string;
  branchId: string; // payment data includes branchId
  failedAt: string;
}

export interface PaymentRefundedPayload {
  paymentId: string;
  orderId: string;
  orderNumber: number;
  customerId: string;
  amount: string; // decimal string
  currency: string;
  reason: string;
  branchId: string; // payment data includes branchId
  refundedAt: string;
}

// ============================================================================
// Kitchen Service Event Payloads
// ============================================================================

export interface KitchenTicketCreatedPayload {
  ticketId: string;
  orderId: string;
  orderNumber: number;
  tableLabel?: string;
  type: string; // DINE_IN, TAKEAWAY, DELIVERY
  branchId: string;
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
  branchId: string;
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
  status: string; // IN_QUEUE, PREPARING, READY, SERVED
  branchId: string;
  changedAt: string;
}

// ============================================================================
// Engagement Service Event Payloads
// ============================================================================

export interface ReviewCreatedPayload {
  reviewId: string;
  foodId: string;
  orderId: string;
  orderItemId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string | null;
  branchId: string; // review data includes branchId
  createdAt: string;
}

export interface ReviewUpdatedPayload {
  reviewId: string;
  rating: number;
  comment: string | null;
  branchId: string;
  updatedAt: string;
}

export interface ReviewDeletedPayload {
  reviewId: string;
  foodId: string;
  branchId: string;
  deletedAt: string;
}

export interface ReviewModeratedPayload {
  reviewId: string;
  isHidden: boolean;
  moderationReason: string | null;
  moderatedById: string;
  moderatedByName: string;
  branchId: string;
  moderatedAt: string;
}

// ============================================================================
// Notification Service Event Payloads
// ============================================================================

export interface NotificationSentPayload {
  notificationId: string;
  recipientUserId: string;
  type: string;
  channel: string; // email, sms, push, in-app
  sentAt: string;
}

export interface NotificationFailedPayload {
  notificationId: string;
  recipientUserId: string;
  type: string;
  channel: string;
  error: string;
  failedAt: string;
}

// ============================================================================
// Workforce Service Event Payloads
// ============================================================================

export interface ShiftClockedInPayload {
  timeClockEntryId: string;
  employeeId: string;
  employeeName: string;
  branchId: string;
  clockedInAt: string;
  shiftId?: string;
}

export interface ShiftClockedOutPayload {
  timeClockEntryId: string;
  employeeId: string;
  employeeName: string;
  branchId: string;
  clockedOutAt: string;
  shiftId?: string;
}
