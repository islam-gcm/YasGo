import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PriceSelector, { clampPrice, initialPrice } from "./PriceSelector";

describe("PriceSelector", () => {
  it("clamps and rounds the initial price inside the backend range", () => {
    expect(clampPrice(400, 500, 900)).toBe(500);
    expect(initialPrice(1_000, 1_500)).toBe(1_300);
  });
  it("shows the 80/20 split and updates from the range control", () => {
    const onChange = vi.fn();
    render(
      <PriceSelector
        estimate={{ currency: "DA", minimum: 1_000, maximum: 2_000 }}
        value={1_500}
        onChange={onChange}
      />,
    );
    expect(screen.getByText(/1.*200/)).toBeInTheDocument();
    expect(screen.getByText(/300/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Offer amount"), {
      target: { value: "1800" },
    });
    expect(onChange).toHaveBeenCalledWith(1_800);
  });
});
