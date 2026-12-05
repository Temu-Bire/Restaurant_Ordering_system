export const toBranchResponse = (branch: any) => ({
  id: branch.id,
  name: branch.name,
  address: branch.address,
  phone: branch.phone,
  isActive: branch.isActive,
  createdAt: branch.createdAt,
  updatedAt: branch.updatedAt,
});