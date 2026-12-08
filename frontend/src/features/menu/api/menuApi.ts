import { api, SERVICE_URLS } from "../../../lib/apiClient";
import { getToken, getUserBranchId } from "../../../lib/session";

export interface ApiCategory {
  id: string;
  name: string;
  isActive?: boolean;
  orderIndex?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ApiFood {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  globalPrice?: number;
  imageUrl: string | null;
  isAvailable: boolean;
  isManuallyAvailable?: boolean;
  isStockOut?: boolean;
  categoryId: string;
  category: { id: string; name: string };
  rating?: number;
  reviewCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ListFoodsParams {
  page?: number;
  limit?: number;
  categoryId?: string;
  branchId?: string;
  isAvailable?: boolean;
  search?: string;
}

export interface PaginatedFoodsResponse {
  data: ApiFood[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export async function listCategories(): Promise<ApiCategory[]> {
  return api.catalog.get<ApiCategory[]>("/categories", { auth: false });
}

export async function createCategory(
  input: string | { name: string; orderIndex?: number }
): Promise<ApiCategory> {
  const payload = typeof input === "string" ? { name: input } : input;
  return api.catalog.post<ApiCategory>("/categories", payload);
}

export async function updateCategory(
  id: string,
  input: string | { name?: string; orderIndex?: number; isActive?: boolean }
): Promise<ApiCategory> {
  const payload = typeof input === "string" ? { name: input } : input;
  return api.catalog.patch<ApiCategory>(`/categories/${id}`, payload);
}

export async function deleteCategory(id: string): Promise<void> {
  await api.catalog.delete(`/categories/${id}`);
}

export async function listFoodsPaginated(
  params?: ListFoodsParams
): Promise<PaginatedFoodsResponse> {
  const query = new URLSearchParams();
  if (params?.page !== undefined) query.set("page", String(params.page));
  if (params?.limit !== undefined) query.set("limit", String(params.limit));
  if (params?.categoryId) query.set("categoryId", params.categoryId);
  if (params?.branchId) query.set("branchId", params.branchId);
  if (params?.isAvailable !== undefined) {
    query.set("isAvailable", String(params.isAvailable));
  }
  if (params?.search) query.set("search", params.search);

  const qs = query.toString();
  const res = await api.catalog.get<PaginatedFoodsResponse | ApiFood[]>(
    `/menu${qs ? `?${qs}` : ""}`,
    { auth: false, branchId: params?.branchId }
  );

  if (Array.isArray(res)) {
    return {
      data: res,
      meta: {
        page: 1,
        limit: res.length || 20,
        total: res.length,
        totalPages: 1,
      },
    };
  }

  return res;
}

export async function listFoods(params?: ListFoodsParams): Promise<ApiFood[]> {
  const res = await listFoodsPaginated({ limit: 100, ...params });
  return res.data ?? [];
}

export async function getFood(id: string, branchId?: string): Promise<ApiFood> {
  const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : "";
  return api.catalog.get<ApiFood>(`/menu/${id}${qs}`, {
    auth: false,
    branchId,
  });
}

export async function createFood(body: {
  name: string;
  description?: string;
  price: number;
  categoryId: string;
  imageUrl?: string;
}): Promise<ApiFood> {
  return api.catalog.post<ApiFood>("/menu", body);
}

export async function updateFood(
  id: string,
  body: Partial<{
    name: string;
    description: string;
    price: number;
    categoryId: string;
    imageUrl: string;
  }>
): Promise<ApiFood> {
  return api.catalog.patch<ApiFood>(`/menu/${id}`, body);
}

export async function updateFoodAvailability(
  id: string,
  isManuallyAvailable: boolean,
  branchId?: string | null
): Promise<ApiFood> {
  const resolvedBranchId = branchId ?? getUserBranchId();
  if (!resolvedBranchId) {
    throw new Error("Branch context is required to update availability");
  }

  return api.catalog.patch<ApiFood>(
    `/menu/${id}/manual-availability?branchId=${encodeURIComponent(resolvedBranchId)}`,
    { isManuallyAvailable },
    { branchId: resolvedBranchId }
  );
}

export async function setBranchFoodOverride(
  id: string,
  branchId: string,
  body: { price?: number; isManuallyAvailable?: boolean }
): Promise<ApiFood> {
  return api.catalog.patch<ApiFood>(
    `/menu/${id}/branch-override?branchId=${encodeURIComponent(branchId)}`,
    body,
    { branchId }
  );
}

export async function deleteFood(id: string): Promise<void> {
  await api.catalog.delete(`/menu/${id}`);
}

export async function uploadFoodImage(id: string, file: File): Promise<ApiFood> {
  const formData = new FormData();
  formData.append("image", file);
  const token = getToken();
  const catalogOrigin = SERVICE_URLS.catalog.replace(/\/+$/, "");
  const res = await fetch(`${catalogOrigin}/api/menu/${id}/image`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as {
      message?: string;
    } | null;
    throw new Error(data?.message ?? "Image upload failed");
  }
  return res.json() as Promise<ApiFood>;
}

export function resolveCatalogImageUrl(imageUrl?: string | null): string {
  if (!imageUrl) return "/doro-wot-feast.jpg";
  const catalogOrigin = SERVICE_URLS.catalog.replace(/\/+$/, "");

  if (imageUrl.startsWith("http://localhost:3000/")) {
    return `${catalogOrigin}${imageUrl.replace(/^http:\/\/localhost:3000/, "")}`;
  }
  if (imageUrl.startsWith("/uploads/")) {
    return `${catalogOrigin}${imageUrl}`;
  }
  return imageUrl;
}

export function mapApiFoodToFoodItem(
  f: ApiFood
): import("../types").FoodItem {
  return {
    id: f.id,
    name: f.name,
    price: f.price,
    globalPrice: f.globalPrice ?? f.price,
    category: f.category.name.toLowerCase(),
    description: f.description ?? undefined,
    gradient: "from-orange-400 to-orange-600",
    available: f.isAvailable,
    isManuallyAvailable: f.isManuallyAvailable ?? f.isAvailable,
    isStockOut: f.isStockOut ?? false,
    imageUrl: resolveCatalogImageUrl(f.imageUrl),
    rating: f.rating ?? 0,
    reviewCount: f.reviewCount ?? 0,
  };
}
