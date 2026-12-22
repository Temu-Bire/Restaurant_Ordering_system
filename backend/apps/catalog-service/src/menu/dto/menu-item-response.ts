import type { Category, Food } from '@prisma/client-catalog';

export type FoodWithCategory = Food & { category: Category };

export const toMenuItemResponse = (food: FoodWithCategory, appUrl: string) => {
  const availableQuantity = food.availableQuantity ?? null;
  const isStockOut = availableQuantity === 0;

  return {
    id: food.id,
    name: food.name,
    description: food.description,
    price: food.price.toNumber(),
    globalPrice: food.price.toNumber(),
    imageUrl: food.imagePath ? `${appUrl}${food.imagePath}` : null,
    isAvailable: food.isAvailable && !isStockOut,
    isManuallyAvailable: food.isAvailable,
    isStockOut,
    availableQuantity,
    categoryId: food.categoryId,
    category: { id: food.category.id, name: food.category.name },
    /** How this product is fulfilled: PREPARED (kitchen) or READY_TO_SERVE (waiter). */
    fulfillmentType: food.fulfillmentType,
    createdAt: food.createdAt,
    updatedAt: food.updatedAt,
  };
};
