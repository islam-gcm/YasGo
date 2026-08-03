export type GeoPoint = { latitude: number; longitude: number };

export function distanceBetweenMeters(
  first?: GeoPoint | null,
  second?: GeoPoint | null,
) {
  if (!first || !second) return Infinity;
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const earthRadius = 6_371_000;
  const latitudeDelta = toRadians(second.latitude - first.latitude);
  const longitudeDelta = toRadians(second.longitude - first.longitude);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(first.latitude)) *
      Math.cos(toRadians(second.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function shouldPublishLocation(
  previous: GeoPoint | null,
  next: GeoPoint,
  lastSentAt: number,
  now = Date.now(),
) {
  if (!previous || !lastSentAt) return true;
  const elapsed = now - lastSentAt;
  if (elapsed >= 15_000) return true;
  return elapsed >= 5_000 && distanceBetweenMeters(previous, next) >= 15;
}

export function nearestWilayaTo(
  coordinates: [number, number],
  wilayas: Wilaya[],
) {
  const [longitude, latitude] = coordinates;
  return wilayas.reduce<Wilaya | null>((nearest, wilaya) => {
    if (!nearest) return wilaya;
    const distanceTo = (candidate: Wilaya) =>
      distanceBetweenMeters(
        { latitude, longitude },
        {
          latitude: candidate.center.coordinates[1],
          longitude: candidate.center.coordinates[0],
        },
      );
    return distanceTo(wilaya) < distanceTo(nearest) ? wilaya : nearest;
  }, null);
}
import type { Wilaya } from "../types";
