import { api } from "../../../lib/apiClient";
import type { OrderType, PaymentMethod } from "../../orders/types";

export interface Settings {
  name: string;
  phone: string;
  address: string;
  currency: string;
  taxRate: number;
  orderTypes: OrderType[];
  deliveryFee: number;
  paymentMethods: PaymentMethod[];
  lowStockMinimum: number;
  maxDeliveryDistanceKm?: number | null;
  minDeliveryOrderAmount?: number | null;
  restaurantLat?: number | null;
  restaurantLng?: number | null;
  deliveryEnabled?: boolean;
  dineInEnabled?: boolean;
  takeawayEnabled?: boolean;
}

export interface UpdateSettingsInput {
  name?: string;
  phone?: string;
  address?: string;
  currency?: string;
  taxRate?: number;
  orderTypes?: OrderType[];
  deliveryFee?: number;
}

const ORDER_TYPE_FROM_API: Record<string, OrderType> = {
  DINE_IN: "dine-in",
  TAKEAWAY: "takeaway",
  DELIVERY: "delivery",
  "dine-in": "dine-in",
  takeaway: "takeaway",
  delivery: "delivery",
};

const ORDER_TYPE_TO_API: Record<OrderType, string> = {
  "dine-in": "DINE_IN",
  takeaway: "TAKEAWAY",
  delivery: "DELIVERY",
};

const PAYMENT_METHOD_FROM_API: Record<string, PaymentMethod> = {
  CASH: "cash",
  CARD: "card",
  MOBILE: "mobile",
  cash: "cash",
  card: "card",
  mobile: "mobile",
};

interface ApiSettings extends Omit<Settings, "orderTypes" | "paymentMethods"> {
  orderTypes?: string[];
  paymentMethods?: string[];
}

function fromApiSettings(raw: ApiSettings): Settings {
  return {
    ...raw,
    orderTypes: (raw.orderTypes ?? [])
      .map((type) => ORDER_TYPE_FROM_API[type])
      .filter((type): type is OrderType => Boolean(type)),
    paymentMethods: (raw.paymentMethods ?? [])
      .map((method) => PAYMENT_METHOD_FROM_API[method])
      .filter((method): method is PaymentMethod => Boolean(method)),
  };
}

function toApiSettingsInput(body: UpdateSettingsInput) {
  return {
    ...body,
    ...(body.orderTypes
      ? { orderTypes: body.orderTypes.map((type) => ORDER_TYPE_TO_API[type]) }
      : {}),
  };
}

export async function getSettings(): Promise<Settings> {
  const raw = await api.catalog.get<ApiSettings>("/settings", { auth: false });
  return fromApiSettings(raw);
}

export async function updateSettings(
  body: UpdateSettingsInput
): Promise<Settings> {
  const raw = await api.catalog.patch<ApiSettings>(
    "/settings",
    toApiSettingsInput(body)
  );
  return fromApiSettings(raw);
}
