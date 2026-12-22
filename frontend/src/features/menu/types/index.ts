export type Category = string;

export interface FoodItem {
  id: string;
  name: string;
  price: number;
  globalPrice?: number;
  category: Category;
  description?: string;
  gradient?: string;
  available: boolean;
  isManuallyAvailable?: boolean;
  isStockOut?: boolean;
  availableQuantity?: number | null;
  imageUrl?: string | null;
  rating?: number;
  reviewCount?: number;
  /** Fulfillment type: PREPARED (kitchen) or READY_TO_SERVE (waiter). */
  fulfillmentType?: 'PREPARED' | 'READY_TO_SERVE';
}

export const CATEGORIES: { value: Category; label: string }[] = [
  { value: "pizza", label: "Pizza" },
  { value: "burger", label: "Burger" },
  { value: "salad", label: "Salad" },
  { value: "drinks", label: "Drinks" },
  { value: "desserts", label: "Desserts" },
  { value: "sides", label: "Sides" },
];
