export const toCategoryResponse = (category: any) => ({
  id: category.id,
  name: category.name,
  isActive: category.isActive,
  orderIndex: category.orderIndex,
  createdAt: category.createdAt,
  updatedAt: category.updatedAt,
});