export type InventoryStatus = "active" | "inactive";

export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";

export type MovementType =
  | "PURCHASE"
  | "RECEIVE"
  | "WASTE"
  | "COUNT"
  | "ADJUSTMENT"
  | "ORDER_CONSUMPTION";

export interface Ingredient {
  id: string;
  name: string;
  description?: string | null;
  stock: number;
  minimum: number;
  unit: string;
  unitCost: number;
  isActive: boolean;
  status: InventoryStatus;
  stockStatus: StockStatus;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  ingredientId: string;
  ingredientName: string;
  unit: string;
  type: MovementType;
  quantityChanged: number;
  previousQuantity: number;
  newQuantity: number;
  reason: string;
  userName: string;
  userRole: string;
  date: string;
}

export interface RecipeLine {
  ingredientId: string;
  quantity: number;
}

export interface CreateInventoryItemInput {
  name: string;
  description?: string;
  stock?: number;
  minimum?: number;
  unit?: string;
  unitCost?: number;
  isActive?: boolean;
}

export const MOVEMENT_TYPE_LABEL: Record<MovementType, string> = {
  PURCHASE: "Stock Received",
  RECEIVE: "Stock Received",
  WASTE: "Waste / Spoilage",
  COUNT: "Physical Count",
  ADJUSTMENT: "Manual Correction",
  ORDER_CONSUMPTION: "Order Prepared",
};

export const isLow = (i: Ingredient) => i.stock <= i.minimum;
