import { describe, it, expect, vi, beforeEach } from "vitest";
import { api } from "../../../lib/apiClient";
import {
  listFoods,
  listFoodsPaginated,
  updateFoodAvailability,
  createCategory,
  updateCategory,
  mapApiFoodToFoodItem,
  resolveCatalogImageUrl,
} from "./menuApi";

vi.mock("../../../lib/apiClient", () => ({
  SERVICE_URLS: {
    catalog: "http://localhost:3012",
  },
  api: {
    catalog: {
      get: vi.fn(),
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

describe("menuApi (catalog-service)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("unwraps paginated /menu responses in listFoods", async () => {
    const mockItem = {
      id: "food-1",
      name: "Doro Wot",
      price: 350,
      globalPrice: 320,
      imageUrl: "/uploads/menu/doro.jpg",
      isAvailable: true,
      isManuallyAvailable: true,
      isStockOut: false,
      availableQuantity: 12,
      categoryId: "cat-1",
      category: { id: "cat-1", name: "Stews" },
    };

    vi.mocked(api.catalog.get).mockResolvedValueOnce({
      data: [mockItem],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });

    const foods = await listFoods();

    expect(api.catalog.get).toHaveBeenCalledWith("/menu?limit=100", {
      auth: false,
    });
    expect(foods).toEqual([mockItem]);
  });

  it("returns pagination metadata in listFoodsPaginated", async () => {
    vi.mocked(api.catalog.get).mockResolvedValueOnce({
      data: [],
      meta: { page: 2, limit: 10, total: 15, totalPages: 2 },
    });

    const res = await listFoodsPaginated({ page: 2, limit: 10, search: "tibs" });
    expect(api.catalog.get).toHaveBeenCalledWith(
      "/menu?page=2&limit=10&search=tibs",
      { auth: false }
    );
    expect(res.meta.totalPages).toBe(2);
  });

  it("calls /menu/:id/manual-availability with isManuallyAvailable", async () => {
    vi.mocked(api.catalog.patch).mockResolvedValueOnce({ id: "food-1" });

    await updateFoodAvailability("food-1", false);

    expect(api.catalog.patch).toHaveBeenCalledWith(
      "/menu/food-1/manual-availability",
      { isManuallyAvailable: false }
    );
  });

  it("supports orderIndex and isActive in category create/update", async () => {
    vi.mocked(api.catalog.post).mockResolvedValueOnce({ id: "cat-1", name: "Drinks" });
    vi.mocked(api.catalog.patch).mockResolvedValueOnce({ id: "cat-1", name: "Beverages" });

    await createCategory({ name: "Drinks", orderIndex: 3 });
    expect(api.catalog.post).toHaveBeenCalledWith("/categories", {
      name: "Drinks",
      orderIndex: 3,
    });

    await updateCategory("cat-1", {
      name: "Beverages",
      orderIndex: 1,
      isActive: false,
    });
    expect(api.catalog.patch).toHaveBeenCalledWith("/categories/cat-1", {
      name: "Beverages",
      orderIndex: 1,
      isActive: false,
    });
  });

  it("resolves catalog image URLs and maps ApiFood fields", () => {
    expect(resolveCatalogImageUrl("/uploads/menu/a.png")).toBe(
      "http://localhost:3012/uploads/menu/a.png"
    );
    expect(resolveCatalogImageUrl("http://localhost:3000/uploads/menu/a.png")).toBe(
      "http://localhost:3012/uploads/menu/a.png"
    );

    const mapped = mapApiFoodToFoodItem({
      id: "food-1",
      name: "Shiro",
      price: 200,
      globalPrice: 180,
      imageUrl: "/uploads/menu/shiro.png",
      isAvailable: false,
      isManuallyAvailable: true,
      isStockOut: true,
      availableQuantity: 0,
      categoryId: "cat-1",
      category: { id: "cat-1", name: "Stews" },
    });

    expect(mapped.globalPrice).toBe(180);
    expect(mapped.isManuallyAvailable).toBe(true);
    expect(mapped.isStockOut).toBe(true);
    expect(mapped.availableQuantity).toBe(0);
    expect(mapped.imageUrl).toBe("http://localhost:3012/uploads/menu/shiro.png");
  });
});
