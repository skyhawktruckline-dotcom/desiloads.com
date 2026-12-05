import type { Load } from "@contracts/types";

export const EQUIPMENT = ["Dry Van", "Reefer", "Flatbed", "Step Deck", "Power Only", "Box Truck"] as const;

export function money(cents: number, currency: "USD" | "CAD") {
  return new Intl.NumberFormat(currency === "USD" ? "en-US" : "en-CA", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export function ratePerMile(load: Pick<Load, "rateCents" | "distanceMiles" | "currency">) {
  return `${new Intl.NumberFormat("en-US", { style: "currency", currency: load.currency }).format(load.rateCents / 100 / load.distanceMiles)}/mi`;
}

export function formatDate(value: Date | string) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export function shortDate(value: Date | string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(new Date(value));
}

export function relativeTime(value: Date | string) {
  const minutes = Math.max(1, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function laneName(load: Pick<Load, "originCity" | "originRegion" | "destinationCity" | "destinationRegion">) {
  return `${load.originCity}, ${load.originRegion} → ${load.destinationCity}, ${load.destinationRegion}`;
}
