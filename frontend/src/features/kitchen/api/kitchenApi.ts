import { api } from "../../../lib/apiClient";

export async function listTickets() {
  return api.kitchen.get<any[]>("/tickets", { auth: true });
}
export async function listStations() {
  return api.kitchen.get<any[]>("/stations", { auth: true });
}
