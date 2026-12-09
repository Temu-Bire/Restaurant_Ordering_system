import { api } from "../../../lib/apiClient";

export async function listPromotions() {
  return api.engagement.get<any[]>("/promotions", { auth: false });
}
export async function listLoyalty() {
  return api.engagement.get<any>("/loyalty", { auth: true });
}
