import { describe, expect, it } from "vitest";
import {
  distanceBetweenMeters,
  nearestWilayaTo,
  shouldPublishLocation,
} from "./location";

describe("live location publication", () => {
  const start = { latitude: 36.7538, longitude: 3.0588 };
  it("publishes the first fix immediately", () =>
    expect(shouldPublishLocation(null, start, 0, 1_000)).toBe(true));
  it("does not spam stationary updates", () =>
    expect(shouldPublishLocation(start, start, 1_000, 6_500)).toBe(false));
  it("publishes meaningful movement after five seconds", () => {
    const moved = { latitude: 36.754, longitude: 3.0588 };
    expect(distanceBetweenMeters(start, moved)).toBeGreaterThan(15);
    expect(shouldPublishLocation(start, moved, 1_000, 6_500)).toBe(true);
  });
  it("publishes a heartbeat after fifteen seconds", () =>
    expect(shouldPublishLocation(start, start, 1_000, 16_000)).toBe(true));
});

describe("pickup wilaya detection", () => {
  it("selects the closest wilaya centre to the GPS fix", () => {
    const wilayas = [
      {
        code: "16",
        nameFr: "Alger",
        nameAr: "Alger",
        center: { coordinates: [3.0588, 36.7538] as [number, number] },
      },
      {
        code: "31",
        nameFr: "Oran",
        nameAr: "Oran",
        center: { coordinates: [-0.6417, 35.6971] as [number, number] },
      },
    ];
    expect(nearestWilayaTo([3.05, 36.75], wilayas)?.code).toBe("16");
  });
});
