import { describe, expect, it } from "vitest";
import { coordinatesOf } from "./RouteMap";

describe("RouteMap coordinate handling", () => {
  it("converts GeoJSON longitude and latitude for Leaflet", () => {
    expect(coordinatesOf({ location: { coordinates: [3.0588, 36.7538] } }, null)).toEqual([36.7538, 3.0588]);
  });

  it("uses the fallback when coordinates are missing or invalid", () => {
    expect(coordinatesOf({}, [1, 2])).toEqual([1, 2]);
    expect(coordinatesOf(["invalid", 3], [4, 5])).toEqual([4, 5]);
  });
});
