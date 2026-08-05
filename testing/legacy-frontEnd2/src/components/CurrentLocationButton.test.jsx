import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CurrentLocationButton from "./CurrentLocationButton";

afterEach(() => vi.restoreAllMocks());

describe("CurrentLocationButton", () => {
  it("captures the device GPS point and confirms selection", () => {
    let resolveLocation;
    const getCurrentPosition = vi.fn((success) => {
      resolveLocation = success;
    });
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { getCurrentPosition },
    });
    const onLocation = vi.fn();

    const view = render(
      <CurrentLocationButton coordinates={null} onLocation={onLocation} />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: /use my current location/i }),
    );

    expect(getCurrentPosition).toHaveBeenCalledOnce();
    act(() =>
      resolveLocation({
        coords: { longitude: 3.0588, latitude: 36.7538, accuracy: 14.4 },
      }),
    );
    expect(onLocation).toHaveBeenCalledWith({
      coordinates: [3.0588, 36.7538],
      accuracyMeters: 14,
    });

    view.rerender(
      <CurrentLocationButton
        coordinates={[3.0588, 36.7538]}
        onLocation={onLocation}
      />,
    );
    expect(
      screen.getByRole("button", { name: /current location selected/i }),
    ).toBeTruthy();
  });
});
