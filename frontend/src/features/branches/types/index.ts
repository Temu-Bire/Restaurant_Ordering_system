export interface Branch {
  id: string;
  name: string;
  address: string;
  phone: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface BranchListResponse {
  data: Branch[];
  meta: PaginationMeta;
}

export interface CreateBranchInput {
  name: string;
  address: string;
  phone: string;
}

export interface UpdateBranchInput {
  name?: string;
  address?: string;
  phone?: string;
  isActive?: boolean;
}
