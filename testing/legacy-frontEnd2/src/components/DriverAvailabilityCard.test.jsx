import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "../lib/api";
import DriverAvailabilityCard from "./DriverAvailabilityCard";

vi.mock("../lib/api", () => ({ apiFetch: vi.fn() }));

const account = {
  id: "driver-1",
  role: "driver",
  status: "active",
  driverApprovalStatus: "approved",
  isOnline: false,
};

const setPermission = (state) => {
  Object.defineProperty(navigator, "permissions", {
    configurable: true,
    value: {
      query: vi.fn().mockResolvedValue({
        state,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    },
  });
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition: vi.fn() },
  });
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("DriverAvailabilityCard", () => {
  it("goes online immediately after permission is granted", async () => {
    setPermission("granted");
    const onAccountChange = vi.fn();
    apiFetch.mockResolvedValue({
      data: { account: { ...account, isOnline: true } },
    });

    render(
      <DriverAvailabilityCard
        account={account}
        onAccountChange={onAccountChange}
        notify={vi.fn()}
      />,
    );
    const toggle = await screen.findByRole("switch", { name: "Go online" });
    await waitFor(() => expect(toggle.disabled).toBe(false));
    fireEvent.click(toggle);

    await waitFor(() =>
      expect(apiFetch).toHaveBeenCalledWith("/drivers/me/availability", {
        method: "PATCH",
        body: { isOnline: true },
      }),
    );
    expect(onAccountChange).toHaveBeenCalledWith({
      ...account,
      isOnline: true,
    });
  });

  it("asks for confirmation before going offline", async () => {
    setPermission("granted");
    apiFetch.mockResolvedValue({
      data: { account: { ...account, isOnline: false } },
    });

    render(
      <DriverAvailabilityCard
        account={{ ...account, isOnline: true }}
        onAccountChange={vi.fn()}
        notify={vi.fn()}
      />,
    );
    const toggle = await screen.findByRole("switch", { name: "Go offline" });
    await waitFor(() => expect(toggle.disabled).toBe(false));
    fireEvent.click(toggle);

    expect(screen.getByRole("dialog", { name: "Go offline?" })).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Go back online", exact: true }),
    );
    expect(apiFetch).not.toHaveBeenCalled();

    fireEvent.click(toggle);
    fireEvent.click(
      screen.getByRole("button", { name: "Confirm", exact: true }),
    );
    await waitFor(() =>
      expect(apiFetch).toHaveBeenCalledWith("/drivers/me/availability", {
        method: "PATCH",
        body: { isOnline: false },
      }),
    );
  });

  it("disables availability and highlights the location banner without permission", async () => {
    setPermission("prompt");
    render(
      <DriverAvailabilityCard
        account={account}
        onAccountChange={vi.fn()}
        notify={vi.fn()}
      />,
    );

    const toggle = await screen.findByRole("switch", { name: "Go online" });
    await waitFor(() => expect(toggle.disabled).toBe(true));
    fireEvent.click(screen.getByTestId("availability-hitbox"));

    expect(screen.getByText("Location access required")).toBeTruthy();
    expect(
      screen
        .getByText("Location access required")
        .closest(".driver-permission-banner").className,
    ).toContain("is-highlighted");
  });

  it("keeps the control disabled for a blocked driver", async () => {
    setPermission("granted");
    render(
      <DriverAvailabilityCard
        account={{ ...account, status: "blocked" }}
        onAccountChange={vi.fn()}
        notify={vi.fn()}
      />,
    );

    const toggle = await screen.findByRole("switch", { name: "Go online" });
    await waitFor(() => expect(toggle.disabled).toBe(true));
    expect(screen.getByText("Availability unavailable")).toBeTruthy();
  });
});
