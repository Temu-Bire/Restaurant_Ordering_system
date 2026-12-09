import { api } from "../../../lib/apiClient";

export async function listEmployees() {
  return api.workforce.get<any[]>("/employees", { auth: true });
}
export async function listShifts() {
  return api.workforce.get<any[]>("/shifts", { auth: true });
}
export async function listShiftAssignments() {
  return api.workforce.get<any[]>("/shifts/assignments", { auth: true });
}
export async function listAttendance() {
  return api.workforce.get<any[]>("/attendance", { auth: true });
}
