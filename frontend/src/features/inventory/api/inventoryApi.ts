import { api } from "../../../lib/apiClient";
import type {
  CreateInventoryItemInput,
  Ingredient,
  StockMovement,
} from "../types";

interface RawIngredient {
  id: string;
  name: string;
  unit: string;
  description?: string | null;
  stock: number;
  minimum: number;
  unitCost: number;
  isActive?: boolean;
  status: string;
  stockStatus: string;
  createdAt: string;
  updatedAt: string;
}

interface RawMovement {
  id: string;
  ingredientId: string;
  ingredientName?: string | null;
  unit?: string | null;
  type: string;
  quantityChanged: number;
  previousQuantity: number;
  newQuantity: number;
  reason?: string | null;
  userName?: string | null;
  userId?: string | null;
  createdAt: string;
  date: string;
}

function mapIngredient(raw: RawIngredient): Ingredient {
  return {
    id: raw.id,
    name: raw.name,
    description: raw.description ?? null,
    stock: raw.stock,
    minimum: raw.minimum,
    unit: raw.unit,
    unitCost: raw.unitCost,
    isActive: raw.isActive ?? raw.status === "active",
    status: (raw.isActive ?? raw.status === "active" ? "active" : "inactive") as Ingredient["status"],
    stockStatus: raw.stockStatus as Ingredient["stockStatus"],
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function mapMovement(raw: RawMovement): StockMovement {
  return {
    id: raw.id,
    ingredientId: raw.ingredientId,
    ingredientName: raw.ingredientName ?? "",
    unit: raw.unit ?? "",
    type: raw.type as StockMovement["type"],
    quantityChanged: raw.quantityChanged,
    previousQuantity: raw.previousQuantity,
    newQuantity: raw.newQuantity,
    reason: raw.reason ?? "",
    userName: raw.userName ?? "System",
    userRole: "",
    date: raw.date ?? raw.createdAt,
  };
}

export async function listIngredients(params?: {
  search?: string;
  stockStatus?: string;
  status?: string;
}): Promise<Ingredient[]> {
  const query = new URLSearchParams();
  if (params?.search) query.set("search", params.search);
  if (params?.stockStatus) query.set("stockStatus", params.stockStatus);
  if (params?.status) query.set("status", params.status);

  const qs = query.toString();
  const raw = await api.catalog.get<RawIngredient[]>(`/inventory${qs ? `?${qs}` : ""}`);
  return (raw ?? []).map(mapIngredient);
}

export async function getIngredient(id: string): Promise<Ingredient> {
  const raw = await api.catalog.get<RawIngredient>(`/inventory/${id}`);
  return mapIngredient(raw);
}

export async function createIngredient(
  data: CreateInventoryItemInput
): Promise<Ingredient> {
  const raw = await api.catalog.post<RawIngredient>("/inventory", data);
  return mapIngredient(raw);
}

export async function updateIngredient(
  id: string,
  data: Partial<CreateInventoryItemInput>
): Promise<Ingredient> {
  const raw = await api.catalog.patch<RawIngredient>(`/inventory/${id}`, data);
  return mapIngredient(raw);
}

export async function deleteIngredient(id: string): Promise<void> {
  await api.catalog.delete(`/inventory/${id}`);
}

export async function toggleIngredientStatus(id: string): Promise<Ingredient> {
  const raw = await api.catalog.patch<RawIngredient>(`/inventory/${id}/status`, {});
  return mapIngredient(raw);
}

export async function receiveStock(
  id: string,
  data: { quantity: number; costPerUnit?: number; notes?: string; reason?: string }
): Promise<Ingredient> {
  const raw = await api.catalog.post<RawIngredient>(`/inventory/${id}/receive`, data);
  return mapIngredient(raw);
}

export async function recordWaste(
  id: string,
  data: { quantity: number; reason: string; notes?: string }
): Promise<Ingredient> {
  const raw = await api.catalog.post<RawIngredient>(`/inventory/${id}/waste`, data);
  return mapIngredient(raw);
}

export async function stockCount(
  id: string,
  data: { countedStock: number; notes?: string }
): Promise<Ingredient> {
  const raw = await api.catalog.post<RawIngredient>(`/inventory/${id}/count`, data);
  return mapIngredient(raw);
}

export async function manualAdjustment(
  id: string,
  data: { newStock: number; reason: string }
): Promise<Ingredient> {
  const raw = await api.catalog.post<RawIngredient>(`/inventory/${id}/adjust`, data);
  return mapIngredient(raw);
}

export async function listStockMovements(params?: {
  ingredientId?: string;
  type?: string;
  limit?: number;
}): Promise<StockMovement[]> {
  const query = new URLSearchParams();
  if (params?.ingredientId) query.set("ingredientId", params.ingredientId);
  if (params?.type) query.set("type", params.type);
  if (params?.limit) query.set("limit", String(params.limit));

  const qs = query.toString();
  const raw = await api.catalog.get<RawMovement[]>(`/inventory/movements${qs ? `?${qs}` : ""}`);
  return (raw ?? []).map(mapMovement);
}

export async function updateStock(id: string, stock: number): Promise<Ingredient> {
  return manualAdjustment(id, { newStock: stock, reason: "Stock update" });
}
