import { api } from "../../../lib/apiClient";
import { listFoods } from "../../menu/api/menuApi";
import type {
  AdminReviewsResponse,
  EligibleOrderItem,
  FoodReviewsResponse,
  Review,
  ReviewStatus,
  StaffReviewSummary,
} from "../types";

interface RawReview {
  id: string;
  foodId: string;
  orderId: string;
  orderItemId: string;
  userId: string;
  userName: string;
  rating: number;
  comment?: string | null;
  status: string;
  moderatedById?: string | null;
  moderatedByName?: string | null;
  moderationReason?: string | null;
  moderatedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface RawSummary {
  foodId: string;
  averageRating: number;
  totalReviews: number;
  ratingDistribution: Record<string, number>;
}

function mapReview(raw: RawReview, foodName?: string): Review {
  const status = (raw.status ?? "APPROVED") as ReviewStatus;
  return {
    id: raw.id,
    foodId: raw.foodId,
    orderId: raw.orderId,
    orderItemId: raw.orderItemId,
    userId: raw.userId,
    userName: raw.userName,
    rating: raw.rating,
    comment: raw.comment ?? null,
    status,
    isHidden: status === "HIDDEN" || status === "REJECTED",
    moderationReason: raw.moderationReason ?? null,
    moderatedById: raw.moderatedById ?? null,
    moderatedByName: raw.moderatedByName ?? null,
    moderatedAt: raw.moderatedAt ?? null,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    user: { id: raw.userId, fullName: raw.userName },
    food: foodName ? { id: raw.foodId, name: foodName } : undefined,
  };
}

async function foodNameMap(): Promise<Map<string, string>> {
  try {
    const foods = await listFoods({ limit: 100 });
    return new Map(foods.map((f) => [f.id, f.name]));
  } catch {
    return new Map();
  }
}

export async function getFoodReviews(
  foodId: string,
  page = 1,
  limit = 10
): Promise<FoodReviewsResponse> {
  const [raw, summary] = await Promise.all([
    api.catalog.get<RawReview[]>(`/reviews/food/${foodId}`, { auth: false }),
    api.catalog.get<RawSummary>(`/reviews/summary/${foodId}`, { auth: false }).catch(
      (): RawSummary => ({
        foodId,
        averageRating: 0,
        totalReviews: 0,
        ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      })
    ),
  ]);

  const all = (raw ?? []).map((r) => mapReview(r));
  const total = summary.totalReviews || all.length;
  const start = (page - 1) * limit;

  return {
    reviews: all.slice(start, start + limit),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    stats: {
      averageRating: summary.averageRating,
      totalReviews: total,
      distribution: Object.fromEntries(
        Object.entries(summary.ratingDistribution).map(([k, v]) => [Number(k), v])
      ),
    },
  };
}

export async function getEligibleItems(): Promise<EligibleOrderItem[]> {
  const raw = await api.catalog.get<
    { orderId: string; orderItemId: string; foodId: string; foodName: string | null }[]
  >("/reviews/eligible-items");
  return (raw ?? []).map((i) => ({
    orderId: i.orderId,
    orderItemId: i.orderItemId,
    foodId: i.foodId,
    foodName: i.foodName,
  }));
}

export async function getMyReviews(
  page = 1,
  limit = 10
): Promise<{ reviews: Review[]; pagination: any }> {
  const raw = await api.catalog.get<RawReview[]>("/reviews/my");
  const names = await foodNameMap();
  const all = (raw ?? []).map((r) => mapReview(r, names.get(r.foodId)));
  const start = (page - 1) * limit;
  return {
    reviews: all.slice(start, start + limit),
    pagination: {
      total: all.length,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(all.length / limit)),
    },
  };
}

export async function createReview(data: {
  orderItemId: string;
  foodId?: string;
  orderId?: string;
  rating: number;
  comment?: string;
}): Promise<Review> {
  let { foodId, orderId } = data;
  if (!foodId || !orderId) {
    const eligible = await getEligibleItems();
    const match = eligible.find((i) => i.orderItemId === data.orderItemId);
    if (!match) {
      throw new Error("This item is not eligible for a review");
    }
    foodId = match.foodId;
    orderId = match.orderId;
  }
  const raw = await api.catalog.post<RawReview>("/reviews", {
    foodId,
    orderId,
    orderItemId: data.orderItemId,
    rating: data.rating,
    comment: data.comment,
  });
  return mapReview(raw);
}

export async function updateReview(
  id: string,
  data: {
    rating?: number;
    comment?: string;
  }
): Promise<Review> {
  const raw = await api.catalog.patch<RawReview>(`/reviews/${id}`, data);
  return mapReview(raw);
}

export async function deleteReview(id: string): Promise<void> {
  await api.catalog.delete(`/reviews/${id}`);
}

export async function getStaffReviewSummary(): Promise<StaffReviewSummary> {
  const names = await foodNameMap();
  const foodIds = [...names.keys()];

  const summaries = await Promise.all(
    foodIds.map(async (foodId) => {
      try {
        const s = await api.catalog.get<RawSummary>(`/reviews/summary/${foodId}`, {
          auth: false,
        });
        return { foodId, foodName: names.get(foodId) ?? "Dish", ...s };
      } catch {
        return null;
      }
    })
  );

  const rated = summaries
    .filter((s): s is NonNullable<typeof s> => s !== null && s.totalReviews > 0)
    .map((s) => ({
      foodId: s.foodId,
      foodName: s.foodName,
      averageRating: s.averageRating,
      reviewCount: s.totalReviews,
    }));

  const byRatingDesc = [...rated].sort((a, b) => b.averageRating - a.averageRating);
  const byRatingAsc = [...rated].sort((a, b) => a.averageRating - b.averageRating);

  const recentRaw = (
    await Promise.all(
      rated.slice(0, 10).map(async (d) => {
        try {
          const list = await api.catalog.get<RawReview[]>(`/reviews/food/${d.foodId}`, {
            auth: false,
          });
          return (list ?? []).map((r) => mapReview(r, d.foodName));
        } catch {
          return [] as Review[];
        }
      })
    )
  )
    .flat()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);

  const totalReviews = rated.reduce((acc, d) => acc + d.reviewCount, 0);
  const averageRating = totalReviews
    ? rated.reduce((acc, d) => acc + d.averageRating * d.reviewCount, 0) / totalReviews
    : 0;

  return {
    averageRating,
    totalReviews,
    topRatedDishes: byRatingDesc.slice(0, 5),
    lowestRatedDishes: byRatingAsc.slice(0, 5),
    recentReviews: recentRaw.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
      food: { id: r.foodId, name: r.food?.name ?? "Dish" },
      user: { id: r.userId, fullName: r.user.fullName },
    })),
  };
}

export async function getAdminReviews(params: {
  page?: number;
  limit?: number;
  status?: string;
  foodId?: string;
  rating?: number;
  search?: string;
}): Promise<AdminReviewsResponse> {
  const page = params.page ?? 1;
  const limit = params.limit ?? 10;

  const statusMap: Record<string, string> = {
    visible: "APPROVED",
    APPROVED: "APPROVED",
    hidden: "HIDDEN",
    HIDDEN: "HIDDEN",
    REJECTED: "REJECTED",
  };

  const query = new URLSearchParams();
  query.set("page", String(page));
  query.set("limit", String(limit));
  if (params.status && params.status !== "all") {
    const mapped = statusMap[params.status] ?? params.status.toUpperCase();
    query.set("status", mapped);
  }
  if (params.foodId) query.set("foodId", params.foodId);
  if (params.rating) query.set("rating", String(params.rating));

  const [res, names, totals] = await Promise.all([
    api.catalog.get<{ data: RawReview[]; meta: { page: number; limit: number; total: number; totalPages: number } }>(
      `/reviews?${query.toString()}`
    ),
    foodNameMap(),
    Promise.all([
      api.catalog.get<{ meta: { total: number } }>("/reviews?page=1&limit=1&status=APPROVED"),
      api.catalog
        .get<{ meta: { total: number } }>("/reviews?page=1&limit=1&status=HIDDEN")
        .catch(() => ({ meta: { total: 0 } })),
      api.catalog.get<{ data: RawReview[]; meta: { total: number } }>(
        "/reviews?page=1&limit=100"
      ),
    ]),
  ]);

  let reviews = (res.data ?? []).map((r) => mapReview(r, names.get(r.foodId)));
  if (params.search) {
    const q = params.search.toLowerCase();
    reviews = reviews.filter(
      (r) =>
        r.user.fullName.toLowerCase().includes(q) ||
        (r.comment ?? "").toLowerCase().includes(q) ||
        (r.food?.name ?? "").toLowerCase().includes(q)
    );
  }

  const [visibleRes, hiddenRes, allRes] = totals;
  const all = allRes.data ?? [];
  const averageRating = all.length
    ? all.reduce((acc, r) => acc + r.rating, 0) / all.length
    : 0;

  return {
    reviews,
    pagination: {
      total: res.meta.total,
      page: res.meta.page,
      limit: res.meta.limit,
      totalPages: res.meta.totalPages,
    },
    stats: {
      averageRating,
      visibleReviewsCount: visibleRes.meta.total,
      hiddenReviewsCount: hiddenRes.meta.total,
      totalReviewsCount: res.meta.total && !params.status ? res.meta.total : allRes.meta.total,
    },
  };
}

export async function moderateReview(
  id: string,
  data: {
    isHidden: boolean;
    moderationReason?: string;
  }
): Promise<Review> {
  const raw = await api.catalog.patch<RawReview>(`/reviews/${id}/moderate`, data);
  return mapReview(raw);
}
