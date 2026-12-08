import { api } from "../../../lib/apiClient";
import type {
  Branch,
  BranchListResponse,
  CreateBranchInput,
  UpdateBranchInput,
} from "../types";

export interface ListBranchesParams {
  page?: number;
  limit?: number;
  isActive?: boolean;
}

export async function listBranches(
  params?: ListBranchesParams
): Promise<BranchListResponse> {
  const query = new URLSearchParams();
  if (params?.page !== undefined) query.set("page", String(params.page));
  if (params?.limit !== undefined) query.set("limit", String(params.limit));
  if (params?.isActive !== undefined) {
    query.set("isActive", String(params.isActive));
  }

  const qs = query.toString();
  const res = await api.catalog.get<BranchListResponse | Branch[]>(
    `/branches${qs ? `?${qs}` : ""}`,
    { auth: false }
  );

  if (Array.isArray(res)) {
    return {
      data: res,
      meta: { page: 1, limit: res.length || 20, total: res.length, totalPages: 1 },
    };
  }

  return res;
}

export async function getBranch(id: string): Promise<Branch> {
  return api.catalog.get<Branch>(`/branches/${id}`, { auth: false });
}

export async function createBranch(data: CreateBranchInput): Promise<Branch> {
  return api.catalog.post<Branch>("/branches", data);
}

export async function updateBranch(
  id: string,
  data: UpdateBranchInput
): Promise<Branch> {
  return api.catalog.patch<Branch>(`/branches/${id}`, data);
}

export async function activateBranch(id: string): Promise<Branch> {
  return api.catalog.patch<Branch>(`/branches/${id}/activate`);
}

export async function deactivateBranch(id: string): Promise<Branch> {
  return api.catalog.patch<Branch>(`/branches/${id}/deactivate`);
}
