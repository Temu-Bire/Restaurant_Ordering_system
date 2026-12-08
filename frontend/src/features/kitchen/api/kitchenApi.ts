import { api } from "../../../lib/apiClient";

export async function listTickets() {
  return api.get<any[]>("/tickets", { auth: true });
}
export async function listStations() {
  return api.get<any[]>("/stations", { auth: true });
}
