import { act, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "../lib/api";
import LiveLocationPublisher, { distanceBetweenMeters, shouldPublishLocation } from "./LiveLocationPublisher";

vi.mock("../lib/api", () => ({ apiFetch: vi.fn() }));

afterEach(() => vi.restoreAllMocks());

describe("automatic location publishing", () => {
  it("recognizes meaningful movement", () => {
    const distance = distanceBetweenMeters(
      { latitude: 36.7538, longitude: 3.0588 },
      { latitude: 36.7548, longitude: 3.0588 },
    );
    expect(distance).toBeGreaterThan(100);
    expect(distance).toBeLessThan(120);
  });

  it("publishes movement after five seconds and stationary heartbeats after fifteen", () => {
    const previous = { latitude: 36.7538, longitude: 3.0588 };
    const moved = { latitude: 36.7541, longitude: 3.0588 };
    expect(shouldPublishLocation(previous, moved, 1000, 5000)).toBe(false);
    expect(shouldPublishLocation(previous, moved, 1000, 6000)).toBe(true);
    expect(shouldPublishLocation(previous, previous, 1000, 16000)).toBe(true);
  });

  it("starts a GPS watch and publishes the first point without a driver action", async () => {
    let onPosition;
    const watchPosition = vi.fn((success) => { onPosition = success; return 7; });
    const clearWatch = vi.fn();
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { watchPosition, clearWatch },
    });
    apiFetch
      .mockResolvedValueOnce({ data: { items: [{ _id: "delivery-1", status: "in_transit" }] } })
      .mockResolvedValueOnce({ data: { location: { deliveryId: "delivery-1", location: { type: "Point", coordinates: [3.0588, 36.7538] }, recordedAt: "2026-07-22T12:00:00.000Z" }, arrivalEligibility: { canMarkArrived: false } } });

    const view = render(<LiveLocationPublisher account={{ id: "driver-1", role: "driver" }} notify={vi.fn()}/>);
    await waitFor(() => expect(watchPosition).toHaveBeenCalledOnce());

    await act(async () => onPosition({
      coords: { latitude: 36.7538, longitude: 3.0588, accuracy: 12 },
      timestamp: Date.parse("2026-07-22T12:00:00.000Z"),
    }));

    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith(
      "/deliveries/delivery-1/location-updates",
      expect.objectContaining({ method: "POST" }),
    ));
    view.unmount();
    expect(clearWatch).toHaveBeenCalledWith(7);
  });
});
