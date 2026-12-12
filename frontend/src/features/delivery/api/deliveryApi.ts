import { api } from "../../../lib/apiClient";
import type { DeliveryQuote, DeliveryQuoteRequest } from "../types";

interface GlobalSettings {
  restaurantLat?: number | null;
  restaurantLng?: number | null;
  maxDeliveryDistanceKm?: number | null;
  minDeliveryOrderAmount?: number | null;
  deliveryFee?: number | null;
}

interface RawQuote {
  eligible: boolean;
  reason?: string;
  deliveryFee: number;
  distanceKm: number | null;
  amount: number | null;
  maxDeliveryDistanceKm: number;
  minDeliveryOrderAmount: number;
}

function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const deltaLat = toRad(lat2 - lat1);
  const deltaLng = toRad(lng2 - lng1);
  const a =
    Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(deltaLng / 2) *
      Math.sin(deltaLng / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function getDeliveryQuote(
  req: DeliveryQuoteRequest
): Promise<DeliveryQuote> {
  const settings = await api.catalog.get<GlobalSettings>("/settings", {
    auth: false,
  });

  const distanceKm =
    settings.restaurantLat != null && settings.restaurantLng != null
      ? haversineKm(
          settings.restaurantLat,
          settings.restaurantLng,
          req.latitude,
          req.longitude
        )
      : undefined;

  const query = new URLSearchParams();
  if (distanceKm !== undefined) query.set("distanceKm", String(distanceKm));
  if (req.subtotal !== undefined) query.set("amount", String(req.subtotal));

  const raw = await api.catalog.get<RawQuote>(
    `/settings/delivery-quote?${query.toString()}`,
    { auth: false }
  );

  return {
    eligible: raw.eligible,
    distanceKm: raw.distanceKm ?? distanceKm ?? 0,
    fee: raw.deliveryFee,
    minOrderMet:
      req.subtotal === undefined || req.subtotal >= raw.minDeliveryOrderAmount,
    minOrderAmount: raw.minDeliveryOrderAmount,
    maxDistanceKm: raw.maxDeliveryDistanceKm,
    message: raw.reason,
  };
}
