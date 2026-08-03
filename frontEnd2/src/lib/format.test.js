import { describe, expect, it } from "vitest";
import {
  centerOf,
  idOf,
  initials,
  items,
  money,
  nearestWilaya,
  stop,
  title,
} from "./format";

describe("format helpers", () => {
  it("extracts arrays from direct, named, and paginated API responses", () => {
    expect(items({ data: [1, 2] })).toEqual([1, 2]);
    expect(items({ data: { offers: [3] } }, "offers")).toEqual([3]);
    expect(items({ data: { items: [4], pagination: {} } })).toEqual([4]);
  });

  it("formats identity and status values", () => {
    expect(initials("Islam Gacem")).toBe("IG");
    expect(title("in_transit")).toBe("In Transit");
    expect(idOf({ _id: "abc" })).toBe("abc");
  });

  it("formats route and pricing fallbacks safely", () => {
    expect(stop({ address: "Alger Centre" })).toBe("Alger Centre");
    expect(centerOf(null)).toEqual([3.0588, 36.7538]);
    expect(money(2500)).toContain("2");
  });

  it("selects the closest wilaya to a captured GPS point", () => {
    const wilayas = [
      { code: "16", center: { coordinates: [3.0588, 36.7538] } },
      { code: "31", center: { coordinates: [-0.6417, 35.6971] } },
    ];

    expect(nearestWilaya(wilayas, [3.05, 36.75])?.code).toBe("16");
    expect(nearestWilaya(wilayas, [])).toBeNull();
  });
});
