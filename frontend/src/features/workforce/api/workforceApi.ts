import { api } from "../../../lib/apiClient";

export async function listEmployees() {
  return api.get<any[]>("/employees", { auth: true });
}
export async function listShifts() {
  return api.get<any[]>("/shifts", { auth: true });
}
export async function listAttendance() {
  return api.get<any[]>("/attendance", { auth: true });
}
