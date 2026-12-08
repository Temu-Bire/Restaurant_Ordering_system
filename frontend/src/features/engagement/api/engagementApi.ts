import { api } from "../../../lib/apiClient";

export async function listPromotions() {
  return api.get<any[]>("/promotions", { auth: false });
}
export async function listLoyalty() {
  return api.get<any>("/loyalty", { auth: true });
}
