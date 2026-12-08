import type { Category, Food } from '@prisma/client-catalog';

export type FoodWithCategory = Food & { category: Category };

export const toMenuItemResponse = (
  food: FoodWithCategory,
  appUrl: string,
  branchOverride?: {
    price?: number;
    isManuallyAvailable: boolean;
    isStockOut: boolean;
  } | null,
) => {
  const effectivePrice =
    branchOverride?.price ?? food.price.toNumber();
  const isAvailable =
    branchOverride
      ? branchOverride.isManuallyAvailable && !branchOverride.isStockOut
      : food.isAvailable;

  return {
    id: food.id,
    name: food.name,
    description: food.description,
    price: effectivePrice,
    globalPrice: food.price.toNumber(),
    imageUrl: food.imagePath ? `${appUrl}${food.imagePath}` : null,
    isAvailable,
    isManuallyAvailable: branchOverride?.isManuallyAvailable ?? food.isAvailable,
    isStockOut: branchOverride?.isStockOut ?? false,
    categoryId: food.categoryId,
    category: { id: food.category.id, name: food.category.name },
    createdAt: food.createdAt,
    updatedAt: food.updatedAt,
  };
};