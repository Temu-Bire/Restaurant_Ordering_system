export interface DomainEvent<T = unknown> {
    id: string;
    type: string;
    version: number;
    occurredAt: string;
    correlationId: string;
    branchId: string | null;
    data: T;
}
export declare const EVENT_NAMES: {
    readonly USER_REGISTERED: "user.registered";
    readonly USER_UPDATED: "user.updated";
    readonly USER_DISABLED: "user.disabled";
    readonly USER_BRANCH_MEMBERSHIP_CHANGED: "user.branch-membership-changed";
    readonly BRANCH_CREATED: "branch.created";
    readonly BRANCH_UPDATED: "branch.updated";
    readonly BRANCH_DELETED: "branch.deleted";
    readonly MENU_ITEM_CREATED: "menu.item.created";
    readonly MENU_ITEM_UPDATED: "menu.item.updated";
    readonly MENU_ITEM_DELETED: "menu.item.deleted";
    readonly MENU_ITEM_AVAILABILITY_CHANGED: "menu.item.availability-changed";
    readonly ORDER_PLACED: "order.placed";
    readonly ORDER_CONFIRMED: "order.confirmed";
    readonly ORDER_CANCELLED: "order.cancelled";
    readonly ORDER_COMPLETED: "order.completed";
    readonly ORDER_READY: "order.ready";
    readonly TABLE_STATUS_CHANGED: "table.status-changed";
    readonly RESERVATION_CREATED: "reservation.created";
    readonly RESERVATION_CANCELLED: "reservation.cancelled";
    readonly STOCK_RESERVED: "stock.reserved";
    readonly STOCK_RESERVATION_RELEASED: "stock.reservation-released";
    readonly STOCK_DEDUCTED: "stock.deducted";
    readonly STOCK_REJECTED: "stock.rejected";
    readonly STOCK_ITEM_OUT: "stock.item-out";
    readonly STOCK_ITEM_RESTORED: "stock.item-restored";
    readonly STOCK_LOW: "stock.low";
    readonly PAYMENT_REQUESTED: "payment.requested";
    readonly PAYMENT_SUCCEEDED: "payment.succeeded";
    readonly PAYMENT_FAILED: "payment.failed";
    readonly PAYMENT_REFUNDED: "payment.refunded";
    readonly KITCHEN_TICKET_CREATED: "kitchen.ticket-created";
    readonly KITCHEN_TICKET_READY: "kitchen.ticket-ready";
    readonly KITCHEN_TICKET_ITEM_STATUS_CHANGED: "kitchen.ticket-item-status-changed";
    readonly REVIEW_CREATED: "review.created";
    readonly REVIEW_UPDATED: "review.updated";
    readonly REVIEW_DELETED: "review.deleted";
    readonly REVIEW_MODERATED: "review.moderated";
    readonly NOTIFICATION_SENT: "notification.sent";
    readonly NOTIFICATION_FAILED: "notification.failed";
    readonly SHIFT_CLOCKED_IN: "shift.clocked-in";
    readonly SHIFT_CLOCKED_OUT: "shift.clocked-out";
    readonly SETTINGS_CHANGED: "settings.changed";
};
export type EventName = (typeof EVENT_NAMES)[keyof typeof EVENT_NAMES];
export interface UserRegisteredPayload {
    userId: string;
    email: string;
    fullName: string;
    globalRole: string;
    branchMemberships: Array<{
        branchId: string;
        role: string;
        isDefault: boolean;
    }>;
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
    price: string;
    imagePath: string | null;
    isAvailable: boolean;
    categoryId: string;
    branchId: string | null;
}
export interface MenuItemUpdatedPayload {
    foodId: string;
    name?: string;
    description?: string | null;
    price?: string;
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
export interface OrderItemEventPayload {
    orderItemId: string;
    foodId: string;
    name: string;
    unitPrice: string;
    quantity: number;
}
export interface OrderPlacedPayload {
    orderId: string;
    orderNumber: number;
    customerId: string;
    customerName: string;
    customerPhone: string;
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
    branchId: string;
    items: OrderItemEventPayload[];
}
export interface OrderConfirmedPayload {
    orderId: string;
    orderNumber: number;
    customerId: string;
    branchId: string;
    confirmedAt: string;
    items: OrderItemEventPayload[];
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
    total: string;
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
    status: string;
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
export interface StockReservationItemPayload {
    ingredientId: string;
    ingredientName: string;
    quantityReserved: string;
}
export interface StockReservedPayload {
    reservationId: string;
    orderId: string;
    orderNumber: number;
    branchId: string;
    items: StockReservationItemPayload[];
    reservedAt: string;
    expiresAt: string;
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
    currentStock: string;
    minimumStock: string;
    occurredAt: string;
}
export interface StockItemRestoredPayload {
    ingredientId: string;
    ingredientName: string;
    branchId: string;
    previousStock: string;
    newStock: string;
    reason: string;
    occurredAt: string;
}
export interface StockItemLowPayload {
    ingredientId: string;
    ingredientName: string;
    branchId: string;
    currentStock: string;
    minimumStock: string;
    occurredAt: string;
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
    branchId: string;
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
    branchId: string;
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
    branchId: string;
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
    branchId: string;
    refundedAt: string;
}
export interface KitchenTicketCreatedPayload {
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
    status: string;
    branchId: string;
    changedAt: string;
}
export interface ReviewCreatedPayload {
    reviewId: string;
    foodId: string;
    orderId: string;
    orderItemId: string;
    userId: string;
    userName: string;
    rating: number;
    comment: string | null;
    branchId: string;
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
export interface NotificationSentPayload {
    notificationId: string;
    recipientUserId: string;
    type: string;
    channel: string;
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
