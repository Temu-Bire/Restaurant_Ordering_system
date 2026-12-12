import { api } from "../../../lib/apiClient";
import { getUserBranchId, getUserRole } from "../../../lib/session";
import { Role } from "../../../shared/types/user";
import type {
  AdminDashboardData,
  AnalyticsData,
  AnalyticsFilterParams,
  Period,
  ReportData,
  StaffDashboardData,
} from "../types";

export type {
  AdminDashboardData,
  AnalyticsData,
  AnalyticsFilterParams,
  Period,
  ReportData,
  StaffDashboardData,
};

export async function getReport(period: Period): Promise<ReportData> {
  return api.reporting.get<ReportData>(`/reports?period=${period}`);
}

export async function getAdminDashboard(period: Period = "weekly"): Promise<AdminDashboardData> {
  const params = new URLSearchParams({ period });
  // Reporting derives the caller role from the JWT; branch managers must
  // scope the report to their branch.
  if (getUserRole() === Role.BRANCH_MANAGER) {
    const branchId = getUserBranchId();
    if (branchId) params.set("branchId", branchId);
  }
  return api.reporting.get<AdminDashboardData>(`/dashboard/admin?${params.toString()}`);
}

export async function getStaffDashboard(): Promise<StaffDashboardData> {
  const branchId = getUserBranchId();
  const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : "";
  return api.reporting.get<StaffDashboardData>(`/dashboard/staff${qs}`);
}

export async function getAnalytics(filters: AnalyticsFilterParams): Promise<AnalyticsData> {
  const query = new URLSearchParams();
  if (filters.period) query.set("period", filters.period);
  if (filters.startDate) query.set("startDate", filters.startDate);
  if (filters.endDate) query.set("endDate", filters.endDate);
  if (filters.orderType) query.set("orderType", filters.orderType);
  if (filters.orderStatus) query.set("orderStatus", filters.orderStatus);
  if (filters.paymentStatus) query.set("paymentStatus", filters.paymentStatus);
  if (filters.category) query.set("category", filters.category);

  const qs = query.toString();
  return api.reporting.get<AnalyticsData>(`/reports/analytics${qs ? `?${qs}` : ""}`);
}