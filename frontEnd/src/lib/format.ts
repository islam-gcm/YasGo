export const idOf = (
  value: { id?: string; _id?: string } | string | null | undefined,
) => (typeof value === "string" ? value : value?.id || value?._id || "");

export const money = (value?: number) =>
  new Intl.NumberFormat("fr-DZ", {
    style: "currency",
    currency: "DZD",
    maximumFractionDigits: 0,
  }).format(value || 0);

export const shortDate = (value?: string) =>
  value
    ? new Intl.DateTimeFormat("fr-DZ", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(value))
    : "—";

export const titleCase = (value?: string) =>
  (value || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());

export const locationLabel = (
  wilaya?: string,
  landmark?: string,
  fallback = "Location",
) =>
  [wilaya?.trim(), landmark?.trim()].filter(Boolean).join(", ") || fallback;

export const stopLabel = (stop?: Partial<Stop>, fallback = "Location") =>
  locationLabel(stop?.wilaya?.nameFr, stop?.address, fallback);

export const listFrom = <T>(data: unknown): T[] => {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    if (Array.isArray(record.items)) return record.items as T[];
    for (const value of Object.values(record))
      if (Array.isArray(value)) return value as T[];
  }
  return [];
};
import type { Stop } from "../types";
